import { createHash, randomUUID } from 'crypto';
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { OnEvent } from '@nestjs/event-emitter';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { RecapApiService } from '../recap/recap-api.service';
import { RecapSyncState } from '../recap/entities/recap-sync-state.entity';
import { CLIENTS_SYNCED_EVENT, ClientsSyncedPayload } from '../clients/clients-sync.service';
import { Minute } from './entities/minute.entity';
import { MinuteAttendee } from './entities/minute-attendee.entity';
import { MinuteCommitment } from './entities/minute-commitment.entity';
import { MinuteAttachment } from './entities/minute-attachment.entity';

export const MINUTES_CURSOR_KEY = 'recap_minutes_modified';
export const MINUTE_COMMITMENTS_CURSOR_KEY = 'recap_minute_commitments_modified';
export const MINUTES_SYNCED_KEY = 'recap_minutes_synced_at';
const PAGE_SIZE = 50;
const COMMITMENTS_PAGE_SIZE = 100;
const BATCH_SIZE = 200;

type RecapUser = { id?: string; firstname?: string; lastname?: string; email?: string; img?: string };

/** Acta tal como la entrega ms_sync_minutes (números como texto, igual que el resto de la integración). */
export interface RecapMinuteRow {
    Contac: Record<string, any>;
    User: RecapUser;
    Commitment: Array<Record<string, any> & { User: RecapUser }>;
    Assistant: Array<Record<string, any> & { User: RecapUser }>;
    Files: Array<{ id: string; type: 'image' | 'document'; file: string; url: string; created: string | null }>;
}

/** Compromiso modificado tal como lo entrega ms_list_commitments. */
interface RecapCommitmentRow {
    Commitment: Record<string, any>;
}

export interface MinutesSyncResult {
    created: number;
    updated: number;
    removed: number;
    commitmentsUpdated: number;
}

const num = (value: unknown): number | null => (value === null || value === undefined || value === '' ? null : Number(value));
const positiveId = (value: unknown): number | null => (num(value) ? Number(value) : null);
const person = (user: RecapUser | undefined, fallbackId?: unknown) => ({
    recapUserId: positiveId(user?.id ?? fallbackId),
    email: (user?.email ?? '').toLowerCase(),
    firstName: user?.firstname ?? '',
    lastName: user?.lastname ?? '',
    img: user?.img || null,
});

/**
 * Copia local de las actas de recapmeeting con sus asistentes, compromisos y adjuntos.
 * - Importación inicial completa al arrancar (si nunca se hizo).
 * - Después de cada sincronización de clientes (cada hora y a las 3:15): actas modificadas, compromisos
 *   modificados (Taskee cambia su estado sin tocar el acta) y actas descartadas.
 * - Cada día (con la sincronización completa de clientes) revisa todas; solo reescribe las que cambiaron.
 * - Al guardar desde My Strategee se refresca esa acta en seguida (refresh).
 */
@Injectable()
export class MinutesSyncService implements OnApplicationBootstrap {
    private readonly logger = new Logger(MinutesSyncService.name);
    private running = false;

    constructor(
        private readonly dataSource: DataSource,
        @InjectRepository(Minute)
        private readonly minuteRepository: Repository<Minute>,
        @InjectRepository(MinuteCommitment)
        private readonly commitmentRepository: Repository<MinuteCommitment>,
        @InjectRepository(RecapSyncState)
        private readonly stateRepository: Repository<RecapSyncState>,
        private readonly recap: RecapApiService,
    ) { }

    get isRunning(): boolean {
        return this.running;
    }

    async isInitialized(): Promise<boolean> {
        return !!(await this.getState(MINUTES_SYNCED_KEY));
    }

    onApplicationBootstrap(): void {
        void this.isInitialized()
            .then((done) => (done ? null : this.sync(true)))
            .catch((error) => this.logger.warn(`No se pudo iniciar la importación de actas: ${error}`));
    }

    /** Comparte el horario de los clientes. La sincronización completa diaria de clientes llega con full = true. */
    @OnEvent(CLIENTS_SYNCED_EVENT, { async: true })
    async onClientsSynced(payload?: ClientsSyncedPayload): Promise<void> {
        try {
            await this.sync(!!payload?.full);
        } catch (error) {
            this.logger.warn(`Falló la sincronización de actas con recapmeeting: ${error}`);
        }
    }

    /** Devuelve null si ya hay una sincronización en curso. */
    async sync(full = false): Promise<MinutesSyncResult | null> {
        if (this.running) {
            return null;
        }
        this.running = true;
        const result: MinutesSyncResult = { created: 0, updated: 0, removed: 0, commitmentsUpdated: 0 };
        try {
            const cursor = full ? null : await this.getState(MINUTES_CURSOR_KEY);
            let maxModified = cursor;
            let maxCommitmentModified: string | null = null;
            for (let page = 1; ; page++) {
                const rows = await this.recap.call<RecapMinuteRow[]>('ms_sync_minutes', null, { modified_since: cursor ?? undefined, page }, 120_000);
                const { created, updated } = await this.applyRows(rows);
                result.created += created;
                result.updated += updated;
                for (const row of rows) {
                    if (!maxModified || row.Contac.modified > maxModified) maxModified = row.Contac.modified;
                    for (const c of row.Commitment ?? []) {
                        if (c.modified && (!maxCommitmentModified || c.modified > maxCommitmentModified)) maxCommitmentModified = c.modified;
                    }
                }
                if (rows.length < PAGE_SIZE) break;
            }
            if (maxModified) await this.setState(MINUTES_CURSOR_KEY, maxModified);

            if (full) {
                // La revisión completa ya trajo todos los compromisos: el cursor avanza al más reciente
                // (fecha de recapmeeting, en su zona horaria) para no volver a pedirlos uno por uno.
                const current = await this.getState(MINUTE_COMMITMENTS_CURSOR_KEY);
                if (maxCommitmentModified && (!current || maxCommitmentModified > current)) {
                    await this.setState(MINUTE_COMMITMENTS_CURSOR_KEY, maxCommitmentModified);
                }
            } else {
                result.commitmentsUpdated = await this.syncCommitments();
            }

            // Actas descartadas en recapmeeting. Una lista vacía casi seguro es un error del origen.
            const ids = await this.recap.call<string[]>('ms_sync_minutes', null, { only_ids: 1 }, 60_000);
            if (ids.length > 0) {
                const keep = new Set(ids.map(Number));
                const local = await this.minuteRepository.find({ select: ['id', 'recapId'] });
                const gone = local.filter((minute) => !keep.has(minute.recapId)).map((minute) => minute.id);
                for (let i = 0; i < gone.length; i += BATCH_SIZE) {
                    await this.minuteRepository.delete({ id: In(gone.slice(i, i + BATCH_SIZE)) });
                }
                result.removed = gone.length;
            }

            await this.setState(MINUTES_SYNCED_KEY, new Date().toISOString());
            if (result.created || result.updated || result.removed || result.commitmentsUpdated) {
                this.logger.log(`Actas sincronizadas: ${JSON.stringify(result)}`);
            }
            return result;
        } finally {
            this.running = false;
        }
    }

    /** Vuelve a copiar actas concretas (después de crearlas o editarlas desde My Strategee). */
    async refresh(recapIds: Array<number | string>): Promise<void> {
        const ids = recapIds.map(Number).filter(Boolean);
        if (ids.length === 0) return;
        const rows = await this.recap.call<RecapMinuteRow[]>('ms_sync_minutes', null, { minute_ids: ids }, 60_000);
        await this.applyRows(rows);
    }

    async removeLocal(recapId: number | string): Promise<void> {
        await this.minuteRepository.delete({ recapId: Number(recapId) });
    }

    /** Actualiza un compromiso con lo que devolvió ms_set_commitment_state. */
    async applyCommitmentState(recapId: number | string, state: { state: string; finished_date: string | null; modified: string }): Promise<void> {
        await this.commitmentRepository.createQueryBuilder().update(MinuteCommitment)
            .set({ state: Number(state.state), finishedDate: validDate(state.finished_date), recapModifiedAt: state.modified })
            .where('recap_id = :recapId', { recapId: Number(recapId) })
            .callListeners(false)
            .execute();
        await this.invalidateMinuteHash([Number(recapId)]);
    }

    /**
     * Un compromiso actualizado por fuera de applyRows deja la huella del acta desactualizada: se borra
     * para que la siguiente revisión completa vuelva a comparar el acta entera.
     */
    private async invalidateMinuteHash(commitmentRecapIds: number[]): Promise<void> {
        if (commitmentRecapIds.length === 0) return;
        await this.minuteRepository.createQueryBuilder().update(Minute).set({ syncHash: '' })
            .where('id IN (SELECT c.minute_id FROM minute_commitments c WHERE c.recap_id IN (:...ids))', { ids: commitmentRecapIds })
            .callListeners(false)
            .execute();
    }

    /**
     * Escribe un lote de actas. Las que no cambiaron (misma huella) no se tocan; en las demás se
     * reemplazan sus hijos. Todo en una transacción por lote y sin listeners (la auditoría
     * escribiría una fila por cada fila sincronizada).
     */
    async applyRows(rows: RecapMinuteRow[]): Promise<{ created: number; updated: number }> {
        if (rows.length === 0) return { created: 0, updated: 0 };
        const existing = await this.minuteRepository.find({
            where: { recapId: In(rows.map((row) => Number(row.Contac.id))) },
            select: ['id', 'recapId', 'syncHash'],
        });
        const byRecapId = new Map(existing.map((minute) => [minute.recapId, minute]));
        const changed = rows.filter((row) => byRecapId.get(Number(row.Contac.id))?.syncHash !== hashOf(row));
        if (changed.length === 0) return { created: 0, updated: 0 };

        let created = 0;
        await this.dataSource.transaction(async (manager) => {
            const minutes = changed.map((row) => {
                const current = byRecapId.get(Number(row.Contac.id));
                if (!current) created++;
                return { ...toMinuteFields(row), id: current?.id ?? randomUUID() };
            });
            const updatedIds = minutes.filter((m) => byRecapId.has(m.recapId)).map((m) => m.id);
            if (updatedIds.length > 0) {
                for (const entity of [MinuteAttendee, MinuteCommitment, MinuteAttachment]) {
                    await manager.createQueryBuilder().delete().from(entity).where('minute_id IN (:...ids)', { ids: updatedIds }).callListeners(false).execute();
                }
            }
            await upsertMinutes(manager, minutes);

            const minuteIdByRecapId = new Map(minutes.map((m) => [m.recapId, m.id]));
            const attendees: Partial<MinuteAttendee>[] = [];
            const commitments: Partial<MinuteCommitment>[] = [];
            const attachments: Partial<MinuteAttachment>[] = [];
            for (const row of changed) {
                const minuteId = minuteIdByRecapId.get(Number(row.Contac.id))!;
                for (const a of row.Assistant ?? []) {
                    attendees.push({ id: randomUUID(), recapId: Number(a.id), minuteId, typeUser: num(a.type_user), state: num(a.state), ...person(a.User, a.user_id) });
                }
                for (const c of row.Commitment ?? []) {
                    commitments.push({
                        id: randomUUID(), recapId: Number(c.id), minuteId, ...person(c.User, c.user_id),
                        description: c.description ?? null, deliveryDate: validDate(c.delivery_date), finishedDate: validDate(c.finished_date),
                        state: Number(c.state ?? 0), priority: num(c.priority), typeCategorie: num(c.type_categorie),
                        recapCreatedAt: c.created ?? null, recapModifiedAt: c.modified ?? null,
                    });
                }
                for (const f of row.Files ?? []) {
                    attachments.push({ id: randomUUID(), recapId: String(f.id), type: f.type, minuteId, fileName: f.file, url: f.url, recapCreatedAt: f.created ?? null });
                }
            }
            await insertInBatches(manager, MinuteAttendee, attendees);
            await insertInBatches(manager, MinuteCommitment, commitments);
            await insertInBatches(manager, MinuteAttachment, attachments);
        });
        return { created, updated: changed.length - created };
    }

    /** Compromisos de actas finalizadas modificados en recapmeeting (por ejemplo, terminados en Taskee). */
    private async syncCommitments(): Promise<number> {
        const cursor = await this.getState(MINUTE_COMMITMENTS_CURSOR_KEY);
        let maxModified = cursor;
        let updated = 0;
        const changedIds: number[] = [];
        for (let page = 1; ; page++) {
            const rows = await this.recap.call<RecapCommitmentRow[]>('ms_list_commitments', null, { modified_since: cursor ?? undefined, page });
            for (const { Commitment: c } of rows) {
                const res = await this.commitmentRepository.createQueryBuilder().update(MinuteCommitment)
                    .set({
                        state: Number(c.state ?? 0), finishedDate: validDate(c.finished_date), deliveryDate: validDate(c.delivery_date),
                        description: c.description ?? null, priority: num(c.priority), recapModifiedAt: c.modified,
                    })
                    .where('recap_id = :recapId AND (recap_modified_at IS NULL OR recap_modified_at <> :modified)', { recapId: Number(c.id), modified: c.modified })
                    .callListeners(false)
                    .execute();
                if (res.affected) {
                    updated += res.affected;
                    changedIds.push(Number(c.id));
                }
                if (!maxModified || c.modified > maxModified) maxModified = c.modified;
            }
            if (rows.length < COMMITMENTS_PAGE_SIZE) break;
        }
        await this.invalidateMinuteHash(changedIds);
        if (maxModified) await this.setState(MINUTE_COMMITMENTS_CURSOR_KEY, maxModified);
        return updated;
    }

    private async getState(key: string): Promise<string | null> {
        return (await this.stateRepository.findOne({ where: { key } }))?.value ?? null;
    }

    private async setState(key: string, value: string): Promise<void> {
        await this.stateRepository.save({ key, value }, { listeners: false });
    }
}

function validDate(value: unknown): string | null {
    const text = value ? String(value).slice(0, 10) : '';
    return /^\d{4}-\d{2}-\d{2}$/.test(text) && text !== '0000-00-00' ? text : null;
}

/**
 * Versión del mapeo a la copia local. Cambiarla obliga a reescribir todas las actas en la siguiente
 * revisión completa (la huella deja de coincidir), por ejemplo al corregir cómo se guarda un campo.
 */
const MAPPING_VERSION = '2';

export function hashOf(row: RecapMinuteRow): string {
    return createHash('sha1').update(MAPPING_VERSION).update(JSON.stringify(row)).digest('hex');
}

export function toMinuteFields(row: RecapMinuteRow) {
    const c = row.Contac;
    const author = person(row.User, c.user_id);
    return {
        recapId: Number(c.id),
        number: Number(c.number ?? 0),
        description: c.description ?? '',
        startDate: c.start_date || null,
        endDate: c.end_date || null,
        duration: c.duration || null,
        state: Number(c.state),
        recapClientId: positiveId(c.client_id),
        recapProjectId: positiveId(c.project_id),
        authorRecapUserId: Number(c.user_id),
        authorEmail: author.email,
        authorFirstName: author.firstName,
        authorLastName: author.lastName,
        authorImg: author.img,
        // recapmeeting distingue "" de null: se conserva tal cual.
        copies: c.copies ?? null,
        hasPassword: c.has_password === true || c.has_password === 'true',
        approval: num(c.approval),
        inApproval: num(c.in_approval),
        wasSent: String(c.was_sent) === '1',
        recapCreatedAt: c.created,
        recapModifiedAt: c.modified,
        syncHash: hashOf(row),
    };
}

/** INSERT ... ON DUPLICATE KEY UPDATE por bloques: crea las nuevas y actualiza las existentes. */
async function upsertMinutes(manager: EntityManager, minutes: Partial<Minute>[]): Promise<void> {
    for (let i = 0; i < minutes.length; i += BATCH_SIZE) {
        await manager.createQueryBuilder().insert().into(Minute).values(minutes.slice(i, i + BATCH_SIZE))
            .orUpdate([
                'number', 'description', 'start_date', 'end_date', 'duration', 'state', 'recap_client_id', 'recap_project_id',
                'author_recap_user_id', 'author_email', 'author_first_name', 'author_last_name', 'author_img', 'copies',
                'has_password', 'approval', 'in_approval', 'was_sent', 'recap_created_at', 'recap_modified_at', 'sync_hash',
            ], ['recap_id'])
            .updateEntity(false).callListeners(false).execute();
    }
}

async function insertInBatches<T>(manager: EntityManager, entity: new () => T, rows: Partial<T>[]): Promise<void> {
    for (let i = 0; i < rows.length; i += BATCH_SIZE) {
        await manager.createQueryBuilder().insert().into(entity).values(rows.slice(i, i + BATCH_SIZE) as any).updateEntity(false).callListeners(false).execute();
    }
}
