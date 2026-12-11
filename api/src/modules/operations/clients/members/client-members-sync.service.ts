import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { RecapApiService } from '../../recap/recap-api.service';
import { RecapSyncState } from '../../recap/entities/recap-sync-state.entity';
import { Client } from '../entities/client.entity';
import { ClientMember } from './entities/client-member.entity';
import { ClientMembersService, RecapMemberRow } from './client-members.service';

/** Fecha de la última sincronización completa de miembros. */
export const MEMBERS_SYNCED_KEY = 'recap_client_members_synced_at';
const BATCH_SIZE = 200;

export interface MembersSyncResult {
    created: number;
    updated: number;
    removed: number;
    skipped: number;
}

/**
 * Copia local de los miembros de los clientes. user_teams no guarda fecha de modificación,
 * así que en cada ejecución se descarga la lista completa (unos cientos de filas) y se compara.
 */
@Injectable()
export class ClientMembersSyncService {
    private readonly logger = new Logger(ClientMembersSyncService.name);

    constructor(
        @InjectRepository(ClientMember)
        private readonly memberRepository: Repository<ClientMember>,
        @InjectRepository(Client)
        private readonly clientRepository: Repository<Client>,
        @InjectRepository(RecapSyncState)
        private readonly stateRepository: Repository<RecapSyncState>,
        private readonly recap: RecapApiService,
        private readonly membersService: ClientMembersService,
    ) { }

    async sync(): Promise<MembersSyncResult> {
        const result: MembersSyncResult = { created: 0, updated: 0, removed: 0, skipped: 0 };
        const rows = await this.recap.call<RecapMemberRow[]>('ms_sync_client_members', null, {}, 60_000);

        const clients = await this.clientRepository.find({ select: ['id', 'recapId'] });
        const clientByRecapId = new Map(clients.map((client) => [client.recapId, client.id]));
        const local = await this.memberRepository.find();
        const localByRecapId = new Map(local.map((member) => [member.recapId, member]));
        const seen = new Set<number>();
        const toInsert: ClientMember[] = [];
        const toUpdate: ClientMember[] = [];

        for (const row of rows) {
            const clientId = clientByRecapId.get(Number(row.client_id));
            if (!clientId) {
                result.skipped++; // El cliente aún no se ha importado; entra en la siguiente ejecución.
                continue;
            }
            const recapId = Number(row.id);
            seen.add(recapId);
            const change = this.membersService.diff(row, clientId, localByRecapId.get(recapId) ?? null);
            if (change.outcome === 'created') toInsert.push(change.member);
            if (change.outcome === 'updated') toUpdate.push(change.member);
        }

        // Pocas sentencias en vez de una por fila: la base puede estar lejos.
        for (let i = 0; i < toInsert.length; i += BATCH_SIZE) {
            // Sin relectura de lo insertado ni listeners: la auditoría escribiría una fila en audit_logs por cada fila sincronizada.
            await this.memberRepository.createQueryBuilder().insert().into(ClientMember).values(toInsert.slice(i, i + BATCH_SIZE)).updateEntity(false).callListeners(false).execute();
        }
        if (toUpdate.length > 0) {
            await this.memberRepository.save(toUpdate, { chunk: BATCH_SIZE, listeners: false });
        }
        result.created = toInsert.length;
        result.updated = toUpdate.length;

        // Una lista vacía casi seguro es un error del origen: no se elimina nada.
        if (rows.length > 0) {
            const gone = local.filter((member) => !seen.has(member.recapId)).map((member) => member.id);
            if (gone.length > 0) {
                await this.memberRepository.delete({ id: In(gone) });
                result.removed = gone.length;
            }
        }
        await this.stateRepository.save({ key: MEMBERS_SYNCED_KEY, value: new Date().toISOString() }, { listeners: false });
        if (result.created || result.updated || result.removed) {
            this.logger.log(`Miembros de clientes sincronizados: ${result.created} nuevos, ${result.updated} actualizados, ${result.removed} eliminados`);
        }
        return result;
    }
}
