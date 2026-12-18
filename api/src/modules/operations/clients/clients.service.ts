import { randomUUID } from 'crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { RecapApiService } from '../recap/recap-api.service';
import { Client } from './entities/client.entity';
import { CreateClientDto, ListClientsDto, UpdateClientDto } from './dto/client.dto';

/** Cliente tal como lo devuelve ms_sync_clients y ms_save_client. */
export interface RecapClientRow {
    id: string;
    name: string;
    description: string;
    img: string | null;
    img_url: string | null;
    state: string;
    user_id: string | null;
    email_copies: string | null;
    created: string;
    modified: string;
}

/** Filas por sentencia al escribir en bloque. */
const BATCH_SIZE = 200;

export interface ClientLogo {
    buffer: Buffer;
    mimetype: string;
    originalname: string;
}

/**
 * Clientes de la empresa. Recapmeeting es el sistema donde se guarda cada cambio (valida y
 * aplica sus reglas); aquí se lee de la copia local y, tras escribir, se actualiza esa copia
 * con la respuesta de recapmeeting para que el cambio se vea de inmediato.
 */
@Injectable()
export class ClientsService {
    constructor(
        @InjectRepository(Client)
        private readonly clientRepository: Repository<Client>,
        private readonly recap: RecapApiService,
    ) { }

    async list(query: ListClientsDto) {
        const page = query.page ?? 1;
        const limit = Math.min(query.limit ?? 20, 100);
        const qb = this.clientRepository.createQueryBuilder('client').where('client.removedFromRecap = false');

        if (query.status === 'active') qb.andWhere('client.isActive = true');
        if (query.status === 'inactive') qb.andWhere('client.isActive = false');
        if (query.search?.trim()) {
            qb.andWhere('(client.name ILIKE :term OR client.description ILIKE :term)', { term: `%${query.search.trim()}%` });
        }

        const [items, total] = await qb
            .orderBy('client.name', 'ASC')
            .skip((page - 1) * limit)
            .take(limit)
            .getManyAndCount();
        return { items, total, page, limit };
    }

    async findOne(id: string): Promise<Client> {
        const client = await this.clientRepository.findOne({ where: { id, removedFromRecap: false } });
        if (!client) {
            throw new NotFoundException(`Cliente con ID ${id} no encontrado`);
        }
        return client;
    }

    /** Crea el cliente en recapmeeting a nombre del usuario y lo copia aquí. El logo es obligatorio. */
    async create(email: string, dto: CreateClientDto, logo?: ClientLogo): Promise<Client> {
        const row = await this.saveInRecap(email, undefined, dto, logo);
        return this.applyRecapRow(row);
    }

    async update(email: string, id: string, dto: UpdateClientDto, logo?: ClientLogo): Promise<Client> {
        const client = await this.findOne(id);
        const row = await this.saveInRecap(email, client.recapId, dto, logo);
        return this.applyRecapRow(row);
    }

    /** Inserta o actualiza la copia local a partir de una fila de recapmeeting (escrituras de la interfaz). */
    async applyRecapRow(row: RecapClientRow): Promise<Client> {
        return (await this.upsertRecapRow(row)).client;
    }

    async upsertRecapRow(row: RecapClientRow): Promise<{ client: Client; outcome: 'created' | 'updated' | 'unchanged' }> {
        const existing = await this.clientRepository.findOne({ where: { recapId: Number(row.id) } });
        const change = this.diff(row, existing);
        if (change.outcome !== 'unchanged') {
            await this.clientRepository.save(change.client);
        }
        return change;
    }

    /**
     * Igual que upsertRecapRow para muchas filas: una consulta para leer las existentes y un
     * INSERT por bloque para las nuevas. Evita una ida y vuelta a la base por fila.
     */
    async upsertRecapRows(rows: RecapClientRow[]): Promise<{ created: number; updated: number }> {
        if (rows.length === 0) {
            return { created: 0, updated: 0 };
        }
        const existing = await this.clientRepository.find({ where: { recapId: In(rows.map((row) => Number(row.id))) } });
        const byRecapId = new Map(existing.map((client) => [client.recapId, client]));
        const toInsert: Client[] = [];
        const toUpdate: Client[] = [];
        for (const row of rows) {
            const change = this.diff(row, byRecapId.get(Number(row.id)) ?? null);
            if (change.outcome === 'created') toInsert.push(change.client);
            if (change.outcome === 'updated') toUpdate.push(change.client);
        }
        for (let i = 0; i < toInsert.length; i += BATCH_SIZE) {
            // Sin relectura de lo insertado ni listeners: la auditoría escribiría una fila en audit_logs por cada fila sincronizada.
            await this.clientRepository.createQueryBuilder().insert().into(Client).values(toInsert.slice(i, i + BATCH_SIZE)).updateEntity(false).callListeners(false).execute();
        }
        if (toUpdate.length > 0) {
            await this.clientRepository.save(toUpdate, { chunk: BATCH_SIZE, listeners: false });
        }
        return { created: toInsert.length, updated: toUpdate.length };
    }

    /** Compara una fila de recapmeeting con la copia local y devuelve la entidad lista para guardar. */
    private diff(row: RecapClientRow, existing: Client | null): { client: Client; outcome: 'created' | 'updated' | 'unchanged' } {
        const recapId = Number(row.id);
        const fields = {
            name: row.name,
            description: row.description ?? '',
            logoFile: row.img || null,
            logoUrl: row.img_url || null,
            isActive: row.state === '1',
            emailCopies: row.email_copies || null,
            recapUserId: row.user_id ? Number(row.user_id) : null,
            recapCreatedAt: row.created ?? null,
            recapModifiedAt: row.modified,
            removedFromRecap: false,
        };
        if (!existing) {
            return { client: this.clientRepository.create({ id: randomUUID(), recapId, ...fields }), outcome: 'created' };
        }
        if (existing.recapModifiedAt === fields.recapModifiedAt && !existing.removedFromRecap) {
            return { client: existing, outcome: 'unchanged' };
        }
        return { client: Object.assign(existing, fields), outcome: 'updated' };
    }

    /** Marca como eliminados los clientes locales cuyo id ya no existe en recapmeeting. */
    async markMissingAsRemoved(recapIds: number[]): Promise<number> {
        const keep = new Set(recapIds);
        const local = await this.clientRepository.find({ where: { removedFromRecap: false }, select: ['id', 'recapId'] });
        const missing = local.filter((client) => !keep.has(client.recapId));
        if (missing.length > 0) {
            await this.clientRepository.update(missing.map((client) => client.id), { removedFromRecap: true });
        }
        return missing.length;
    }

    private saveInRecap(email: string, recapId: number | undefined, dto: UpdateClientDto, logo?: ClientLogo): Promise<RecapClientRow> {
        const form = new FormData();
        form.set('user_email', email);
        if (recapId !== undefined) form.set('client_id', String(recapId));
        if (dto.name !== undefined) form.set('name', dto.name);
        if (dto.description !== undefined) form.set('description', dto.description);
        if (dto.isActive !== undefined) form.set('state', dto.isActive ? '1' : '0');
        if (logo) {
            form.set('img', new Blob([new Uint8Array(logo.buffer)], { type: logo.mimetype }), logo.originalname);
        }
        return this.recap.callMultipart<RecapClientRow>('ms_save_client', form, 60_000);
    }
}
