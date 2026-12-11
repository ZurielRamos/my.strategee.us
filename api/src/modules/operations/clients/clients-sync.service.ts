import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Repository } from 'typeorm';
import { RecapApiService } from '../recap/recap-api.service';
import { RecapSyncState } from '../recap/entities/recap-sync-state.entity';
import { ClientsService, RecapClientRow } from './clients.service';
import { ClientMembersSyncService, MEMBERS_SYNCED_KEY, MembersSyncResult } from './members/client-members-sync.service';

export const CLIENTS_CURSOR_KEY = 'recap_clients_modified';
/** Se emite al terminar cada sincronización de clientes; los proyectos se sincronizan a continuación. */
export const CLIENTS_SYNCED_EVENT = 'recap.clients.synced';
export interface ClientsSyncedPayload {
    /** Fue la sincronización completa (diaria o manual): las dependientes también revisan todo. */
    full: boolean;
}
const PAGE_SIZE = 100;

export interface ClientsSyncResult {
    created: number;
    updated: number;
    removed: number;
    members: MembersSyncResult;
}

/**
 * Mantiene la copia local de los clientes igual a la de recapmeeting.
 * - La primera ejecución (sin cursor) importa todos; las siguientes solo traen lo modificado.
 * - En cada ejecución compara los ids vigentes para detectar clientes eliminados en recapmeeting.
 * - Al terminar, sincroniza los miembros (asistentes externos) de los clientes.
 */
@Injectable()
export class ClientsSyncService {
    private readonly logger = new Logger(ClientsSyncService.name);
    private running = false;

    constructor(
        @InjectRepository(RecapSyncState)
        private readonly stateRepository: Repository<RecapSyncState>,
        private readonly recap: RecapApiService,
        private readonly clientsService: ClientsService,
        private readonly membersSync: ClientMembersSyncService,
        private readonly eventEmitter: EventEmitter2,
    ) { }

    get isRunning(): boolean {
        return this.running;
    }

    /** La importación inicial terminó: hay cursor de clientes y los miembros se sincronizaron al menos una vez. */
    async isInitialized(): Promise<boolean> {
        const keys = await this.stateRepository.find({ where: [{ key: CLIENTS_CURSOR_KEY }, { key: MEMBERS_SYNCED_KEY }] });
        return keys.filter((state) => !!state.value).length === 2;
    }

    async hasCursor(): Promise<boolean> {
        return !!(await this.stateRepository.findOne({ where: { key: CLIENTS_CURSOR_KEY } }))?.value;
    }

    /** Devuelve null si ya hay una sincronización en curso. Con full ignora el cursor y reimporta todo. */
    async sync(full = false): Promise<ClientsSyncResult | null> {
        if (this.running) {
            return null;
        }
        this.running = true;
        const result: ClientsSyncResult = { created: 0, updated: 0, removed: 0, members: { created: 0, updated: 0, removed: 0, skipped: 0 } };
        try {
            const cursor = full ? null : (await this.stateRepository.findOne({ where: { key: CLIENTS_CURSOR_KEY } }))?.value ?? null;
            let maxModified = cursor;

            for (let page = 1; ; page++) {
                const rows = await this.recap.call<RecapClientRow[]>('ms_sync_clients', null, { modified_since: cursor ?? undefined, page });
                const { created, updated } = await this.clientsService.upsertRecapRows(rows);
                result.created += created;
                result.updated += updated;
                for (const row of rows) {
                    if (!maxModified || row.modified > maxModified) maxModified = row.modified;
                }
                if (rows.length < PAGE_SIZE) break;
            }

            // Un listado vacío casi seguro es un error del origen: no se marca nada como eliminado.
            const ids = await this.recap.call<string[]>('ms_sync_clients', null, { only_ids: 1 });
            if (ids.length > 0) {
                result.removed = await this.clientsService.markMissingAsRemoved(ids.map(Number));
            }

            if (maxModified) {
                await this.stateRepository.save({ key: CLIENTS_CURSOR_KEY, value: maxModified }, { listeners: false });
            }
            // Los miembros dependen de que sus clientes ya estén importados.
            result.members = await this.membersSync.sync();
            this.eventEmitter.emit(CLIENTS_SYNCED_EVENT, { full } satisfies ClientsSyncedPayload);
            if (result.created || result.updated || result.removed) {
                this.logger.log(`Clientes sincronizados: ${result.created} nuevos, ${result.updated} actualizados, ${result.removed} eliminados`);
            }
            return result;
        } finally {
            this.running = false;
        }
    }
}
