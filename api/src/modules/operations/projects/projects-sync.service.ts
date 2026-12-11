import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { OnEvent } from '@nestjs/event-emitter';
import { In, Repository } from 'typeorm';
import { RecapApiService } from '../recap/recap-api.service';
import { RecapSyncState } from '../recap/entities/recap-sync-state.entity';
import { Client } from '../clients/entities/client.entity';
import { CLIENTS_SYNCED_EVENT, ClientsSyncService } from '../clients/clients-sync.service';
import { Project } from './entities/project.entity';
import { ProjectMember } from './entities/project-member.entity';
import { ProjectsService, RecapProjectRow } from './projects.service';
import { ProjectMembersService, RecapProjectMemberRow } from './project-members.service';

export const PROJECTS_SYNCED_KEY = 'recap_projects_synced_at';
const PAGE_SIZE = 100;
const BATCH_SIZE = 200;

export interface ProjectsSyncResult {
    projects: { created: number; updated: number; removed: number; skipped: number };
    members: { created: number; updated: number; removed: number; skipped: number };
}

/**
 * Copia local de los proyectos y sus miembros. Corre justo después de cada sincronización de
 * clientes (los proyectos dependen de ellos), así comparte su horario: al arrancar, cada hora y
 * cada día a las 3:15. Son pocos registros: siempre se trae la lista completa y se compara.
 */
@Injectable()
export class ProjectsSyncService implements OnApplicationBootstrap {
    private readonly logger = new Logger(ProjectsSyncService.name);
    private running = false;

    constructor(
        @InjectRepository(RecapSyncState)
        private readonly stateRepository: Repository<RecapSyncState>,
        @InjectRepository(Client)
        private readonly clientRepository: Repository<Client>,
        @InjectRepository(Project)
        private readonly projectRepository: Repository<Project>,
        @InjectRepository(ProjectMember)
        private readonly memberRepository: Repository<ProjectMember>,
        private readonly recap: RecapApiService,
        private readonly projectsService: ProjectsService,
        private readonly membersService: ProjectMembersService,
        private readonly clientsSync: ClientsSyncService,
    ) { }

    get isRunning(): boolean {
        return this.running;
    }

    async isInitialized(): Promise<boolean> {
        return !!(await this.stateRepository.findOne({ where: { key: PROJECTS_SYNCED_KEY } }))?.value;
    }

    /** Si los clientes ya estaban importados pero los proyectos no, no habrá evento de clientes que los dispare. */
    onApplicationBootstrap(): void {
        void Promise.all([this.isInitialized(), this.clientsSync.isInitialized()])
            .then(([projectsDone, clientsDone]) => (clientsDone && !projectsDone ? this.sync() : null))
            .catch((error) => this.logger.warn(`No se pudo iniciar la importación de proyectos: ${error}`));
    }

    @OnEvent(CLIENTS_SYNCED_EVENT, { async: true })
    async onClientsSynced(): Promise<void> {
        try {
            await this.sync();
        } catch (error) {
            this.logger.warn(`Falló la sincronización de proyectos con recapmeeting: ${error}`);
        }
    }

    /** Devuelve null si ya hay una sincronización en curso. */
    async sync(): Promise<ProjectsSyncResult | null> {
        if (this.running) {
            return null;
        }
        this.running = true;
        try {
            const projects = await this.syncProjects();
            const members = await this.syncMembers();
            await this.stateRepository.save({ key: PROJECTS_SYNCED_KEY, value: new Date().toISOString() }, { listeners: false });
            const result = { projects, members };
            if (projects.created || projects.updated || projects.removed || members.created || members.updated || members.removed) {
                this.logger.log(`Proyectos sincronizados: ${JSON.stringify(result)}`);
            }
            return result;
        } finally {
            this.running = false;
        }
    }

    private async syncProjects() {
        const rows: RecapProjectRow[] = [];
        for (let page = 1; ; page++) {
            const batch = await this.recap.call<RecapProjectRow[]>('ms_sync_projects', null, { page });
            rows.push(...batch);
            if (batch.length < PAGE_SIZE) break;
        }
        const clients = await this.clientRepository.find({ select: ['id', 'recapId'] });
        const { created, updated, skipped } = await this.projectsService.upsertRecapRows(rows, new Map(clients.map((c) => [c.recapId, c.id])));
        // Una lista vacía casi seguro es un error del origen: no se marca nada como eliminado.
        const removed = rows.length > 0 ? await this.projectsService.markMissingAsRemoved(rows.map((row) => Number(row.id))) : 0;
        return { created, updated, removed, skipped };
    }

    private async syncMembers() {
        const result = { created: 0, updated: 0, removed: 0, skipped: 0 };
        const rows = await this.recap.call<RecapProjectMemberRow[]>('ms_sync_project_members', null, {}, 60_000);
        const projects = await this.projectRepository.find({ select: ['id', 'recapId'] });
        const projectByRecapId = new Map(projects.map((p) => [p.recapId, p.id]));
        const local = await this.memberRepository.find();
        const localByKey = new Map(local.map((m) => [`${m.projectId}:${m.recapUserId}`, m]));
        const seen = new Set<string>();
        const toInsert: ProjectMember[] = [];
        const toUpdate: ProjectMember[] = [];

        for (const row of rows) {
            const projectId = projectByRecapId.get(Number(row.project_id));
            if (!projectId) {
                result.skipped++;
                continue;
            }
            const key = `${projectId}:${Number(row.user_id)}`;
            seen.add(key);
            const change = this.membersService.diff(row, projectId, localByKey.get(key) ?? null);
            if (change.outcome === 'created') toInsert.push(change.entity);
            if (change.outcome === 'updated') toUpdate.push(change.entity);
        }

        // Primero se borra lo que ya no existe: un usuario quitado y vuelto a agregar llega con otro id.
        if (rows.length > 0) {
            const gone = local.filter((m) => !seen.has(`${m.projectId}:${m.recapUserId}`)).map((m) => m.id);
            for (let i = 0; i < gone.length; i += BATCH_SIZE) {
                await this.memberRepository.delete({ id: In(gone.slice(i, i + BATCH_SIZE)) });
            }
            result.removed = gone.length;
        }
        for (let i = 0; i < toInsert.length; i += BATCH_SIZE) {
            // Sin relectura de lo insertado ni listeners: la auditoría escribiría una fila en audit_logs por cada fila sincronizada.
            await this.memberRepository.createQueryBuilder().insert().into(ProjectMember).values(toInsert.slice(i, i + BATCH_SIZE)).updateEntity(false).callListeners(false).execute();
        }
        if (toUpdate.length > 0) {
            await this.memberRepository.save(toUpdate, { chunk: BATCH_SIZE, listeners: false });
        }
        result.created = toInsert.length;
        result.updated = toUpdate.length;
        return result;
    }
}
