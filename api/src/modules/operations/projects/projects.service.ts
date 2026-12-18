import { randomUUID } from 'crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { RecapApiService } from '../recap/recap-api.service';
import { Client } from '../clients/entities/client.entity';
import { ClientLogo, ClientsService } from '../clients/clients.service';
import { Project } from './entities/project.entity';
import { ProjectMember } from './entities/project-member.entity';
import { RecapProjectMemberRow, toProjectMemberFields } from './project-member.mapper';
import { CreateProjectDto, ListProjectsDto, UpdateProjectDto } from './dto/project.dto';

/** Proyecto tal como lo devuelve ms_sync_projects y ms_save_project. */
export interface RecapProjectRow {
    id: string;
    name: string;
    description: string;
    number: string;
    img: string | null;
    img_url: string | null;
    state: string;
    client_id: string;
    user_id: string | null;
    email_copies: string | null;
    created: string;
    modified: string;
    minutes_count: string;
    /** Solo al crear: los miembros iniciales (al menos el creador). */
    members?: RecapProjectMemberRow[];
}

export type Change<T> = { entity: T; outcome: 'created' | 'updated' | 'unchanged' };

const BATCH_SIZE = 200;
const COMPARED = [
    'clientId', 'name', 'description', 'startNumber', 'minutesCount', 'logoFile', 'logoUrl', 'isActive',
    'emailCopies', 'recapUserId', 'recapCreatedAt', 'recapModifiedAt', 'removedFromRecap',
] as const;

/**
 * Proyectos de los clientes. Recapmeeting aplica las reglas y guarda cada cambio; aquí se lee la
 * copia local y, tras escribir, se actualiza con la respuesta de recapmeeting.
 */
@Injectable()
export class ProjectsService {
    constructor(
        @InjectRepository(Project)
        private readonly projectRepository: Repository<Project>,
        @InjectRepository(Client)
        private readonly clientRepository: Repository<Client>,
        @InjectRepository(ProjectMember)
        private readonly memberRepository: Repository<ProjectMember>,
        private readonly clientsService: ClientsService,
        private readonly recap: RecapApiService,
    ) { }

    async list(query: ListProjectsDto) {
        const page = query.page ?? 1;
        const limit = Math.min(query.limit ?? 24, 100);
        const qb = this.projectRepository.createQueryBuilder('project')
            .leftJoinAndSelect('project.client', 'client')
            .where('project.removedFromRecap = false');

        if (query.clientId) qb.andWhere('project.clientId = :clientId', { clientId: query.clientId });
        if (query.status === 'active') qb.andWhere('project.isActive = true');
        if (query.status === 'inactive') qb.andWhere('project.isActive = false');
        if (query.search?.trim()) {
            qb.andWhere('(project.name ILIKE :term OR project.description ILIKE :term OR client.name ILIKE :term)', { term: `%${query.search.trim()}%` });
        }

        const [items, total] = await qb.orderBy('project.name', 'ASC').skip((page - 1) * limit).take(limit).getManyAndCount();
        return { items, total, page, limit };
    }

    async findOne(id: string): Promise<Project> {
        const project = await this.projectRepository.findOne({ where: { id, removedFromRecap: false }, relations: { client: true } });
        if (!project) {
            throw new NotFoundException(`Proyecto con ID ${id} no encontrado`);
        }
        return project;
    }

    /** Crea el proyecto en recapmeeting a nombre del usuario (queda como miembro) y lo copia aquí. El logo es obligatorio. */
    async create(email: string, dto: CreateProjectDto, logo?: ClientLogo): Promise<Project> {
        const client = await this.clientsService.findOne(dto.clientId);
        const row = await this.saveInRecap(email, undefined, client.recapId, dto, logo);
        const project = await this.applyRecapRow(row);
        // Recapmeeting agrega al creador como miembro: se copia ya, sin esperar la sincronización.
        if (row.members?.length) {
            await this.memberRepository.save(row.members.map((member) =>
                this.memberRepository.create({ id: randomUUID(), ...toProjectMemberFields(member, project.id) })));
        }
        return project;
    }

    async update(email: string, id: string, dto: UpdateProjectDto, logo?: ClientLogo): Promise<Project> {
        const project = await this.findOne(id);
        const clientRecapId = dto.clientId ? (await this.clientsService.findOne(dto.clientId)).recapId : project.client.recapId;
        const row = await this.saveInRecap(email, project.recapId, clientRecapId, dto, logo);
        return this.applyRecapRow(row);
    }

    /** Guarda en la copia local una fila que acaba de devolver recapmeeting. */
    async applyRecapRow(row: RecapProjectRow): Promise<Project> {
        const client = await this.clientRepository.findOne({ where: { recapId: Number(row.client_id) } });
        if (!client) {
            throw new NotFoundException('El cliente del proyecto aún no está sincronizado');
        }
        const existing = await this.projectRepository.findOne({ where: { recapId: Number(row.id) } });
        const change = this.diff(row, client.id, existing);
        if (change.outcome !== 'unchanged') {
            await this.projectRepository.save(change.entity);
        }
        return this.findOne(change.entity.id);
    }

    /** Escritura en bloque para la sincronización: una lectura y un INSERT por cada 200 filas nuevas. */
    async upsertRecapRows(rows: RecapProjectRow[], clientIdByRecapId: Map<number, string>): Promise<{ created: number; updated: number; skipped: number }> {
        const known = rows.filter((row) => clientIdByRecapId.has(Number(row.client_id)));
        const skipped = rows.length - known.length;
        if (known.length === 0) {
            return { created: 0, updated: 0, skipped };
        }
        const existing = await this.projectRepository.find({ where: { recapId: In(known.map((row) => Number(row.id))) } });
        const byRecapId = new Map(existing.map((project) => [project.recapId, project]));
        const toInsert: Project[] = [];
        const toUpdate: Project[] = [];
        for (const row of known) {
            const change = this.diff(row, clientIdByRecapId.get(Number(row.client_id))!, byRecapId.get(Number(row.id)) ?? null);
            if (change.outcome === 'created') toInsert.push(change.entity);
            if (change.outcome === 'updated') toUpdate.push(change.entity);
        }
        for (let i = 0; i < toInsert.length; i += BATCH_SIZE) {
            // Sin relectura de lo insertado ni listeners: la auditoría escribiría una fila en audit_logs por cada fila sincronizada.
            await this.projectRepository.createQueryBuilder().insert().into(Project).values(toInsert.slice(i, i + BATCH_SIZE)).updateEntity(false).callListeners(false).execute();
        }
        if (toUpdate.length > 0) {
            await this.projectRepository.save(toUpdate, { chunk: BATCH_SIZE, listeners: false });
        }
        return { created: toInsert.length, updated: toUpdate.length, skipped };
    }

    async markMissingAsRemoved(recapIds: number[]): Promise<number> {
        const keep = new Set(recapIds);
        const local = await this.projectRepository.find({ where: { removedFromRecap: false }, select: ['id', 'recapId'] });
        const missing = local.filter((project) => !keep.has(project.recapId));
        if (missing.length > 0) {
            await this.projectRepository.update(missing.map((project) => project.id), { removedFromRecap: true });
        }
        return missing.length;
    }

    /** Compara una fila de recapmeeting con la copia local (todos los campos: la sincronización trae la lista completa). */
    diff(row: RecapProjectRow, clientId: string, existing: Project | null): Change<Project> {
        const fields = {
            clientId,
            name: row.name,
            description: row.description ?? '',
            startNumber: Number(row.number) || 1,
            minutesCount: Number(row.minutes_count) || 0,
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
            return { entity: this.projectRepository.create({ id: randomUUID(), recapId: Number(row.id), ...fields }), outcome: 'created' };
        }
        if (COMPARED.every((key) => (existing[key] ?? null) === (fields[key] ?? null))) {
            return { entity: existing, outcome: 'unchanged' };
        }
        return { entity: Object.assign(existing, fields), outcome: 'updated' };
    }

    private saveInRecap(email: string, recapId: number | undefined, clientRecapId: number, dto: UpdateProjectDto, logo?: ClientLogo): Promise<RecapProjectRow> {
        const form = new FormData();
        form.set('user_email', email);
        if (recapId !== undefined) form.set('project_id', String(recapId));
        form.set('client_id', String(clientRecapId));
        if (dto.name !== undefined) form.set('name', dto.name);
        if (dto.description !== undefined) form.set('description', dto.description);
        if (dto.startNumber !== undefined) form.set('number', String(dto.startNumber));
        if (dto.emailCopies !== undefined) form.set('email_copies', dto.emailCopies.join(','));
        if (dto.isActive !== undefined) form.set('state', dto.isActive ? '1' : '0');
        if (logo) {
            form.set('img', new Blob([new Uint8Array(logo.buffer)], { type: logo.mimetype }), logo.originalname);
        }
        return this.recap.callMultipart<RecapProjectRow>('ms_save_project', form, 60_000);
    }
}
