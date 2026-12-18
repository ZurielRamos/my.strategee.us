import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, Repository, SelectQueryBuilder, WhereExpressionBuilder } from 'typeorm';
import { Employee } from '@modules/core/employees/entities/employee.entity';
import { Client } from '../clients/entities/client.entity';
import { Project } from '../projects/entities/project.entity';
import { Minute } from './entities/minute.entity';
import { MinuteAttendee } from './entities/minute-attendee.entity';
import { MinuteCommitment } from './entities/minute-commitment.entity';
import { MinuteAttachment } from './entities/minute-attachment.entity';
import { RecapSyncState } from '../recap/entities/recap-sync-state.entity';
import { CLIENTS_CURSOR_KEY } from '../clients/clients-sync.service';
import { PROJECTS_SYNCED_KEY } from '../projects/projects-sync.service';

export interface AdminMinutesQuery {
    page?: number;
    limit?: number;
    search?: string;
    clientId?: string;
    projectId?: string;
    /** finished: finalizadas; drafts: borradores propios; all: ambas. */
    status?: 'all' | 'finished' | 'drafts';
}

/** Mismo tamaño de página que ms_list_minutes (PAGINATION_LIMIT de recapmeeting). */
const PAGE_SIZE = 50;
const FINISHED = 0;

/** Proyectos (id de recapmeeting) donde el usuario :email es miembro, según la copia local de projects_privacity. */
const MEMBER_PROJECTS = `SELECT p.recap_id FROM projects p JOIN project_members m ON m.project_id = p.id
    WHERE p.removed_from_recap = false AND LOWER(m.email) = :email`;

type Person = { recapUserId: number | null; email: string; firstName: string; lastName: string; img: string | null };

/** Quién consulta: su correo (para reconocer sus actas y sus proyectos) y si es administrador. */
export interface MinuteViewer {
    email: string;
    isAdmin: boolean;
}

/** Borrador y borrador en edición: solo los ve su autor. */
const DRAFT_STATES = [1, 4];
/** Lo que un administrador ve aunque no sea suyo: finalizadas y por calificar. */
const ADMIN_STATES = [0, 3];

/**
 * Lecturas de actas desde la copia local, con la misma forma de respuesta que ms_list_minutes /
 * ms_view_minute de recapmeeting (la app no cambia). Reglas de visibilidad:
 * - El autor ve siempre sus actas, en cualquier estado.
 * - Un empleado ve además las actas finalizadas de los proyectos donde es miembro (como la web de
 *   recapmeeting, por projects_privacity). Las protegidas con contraseña aparecen, pero no las abre.
 * - Un administrador ve además todas las finalizadas y por calificar, incluidas las protegidas.
 * - Los borradores solo los ve su autor, también para los administradores.
 * Cada usuario trae además employee_id: el empleado de My Strategee con ese correo, si existe.
 */
@Injectable()
export class MinutesStoreService {
    constructor(
        @InjectRepository(Minute) private readonly minuteRepository: Repository<Minute>,
        @InjectRepository(MinuteAttendee) private readonly attendeeRepository: Repository<MinuteAttendee>,
        @InjectRepository(MinuteCommitment) private readonly commitmentRepository: Repository<MinuteCommitment>,
        @InjectRepository(MinuteAttachment) private readonly attachmentRepository: Repository<MinuteAttachment>,
        @InjectRepository(Client) private readonly clientRepository: Repository<Client>,
        @InjectRepository(Project) private readonly projectRepository: Repository<Project>,
        @InjectRepository(Employee) private readonly employeeRepository: Repository<Employee>,
        @InjectRepository(RecapSyncState) private readonly stateRepository: Repository<RecapSyncState>,
    ) { }

    async list(viewer: MinuteViewer, page = 1, clientId?: string, projectId?: string) {
        const qb = this.visibleTo(viewer, 'all');
        if (clientId) qb.andWhere('minute.recapClientId = :clientId', { clientId: Number(clientId) });
        if (projectId) qb.andWhere('minute.recapProjectId = :projectId', { projectId: Number(projectId) });
        const minutes = await qb.orderBy('minute.recapCreatedAt', 'DESC').addOrderBy('minute.recapId', 'DESC')
            .skip((Math.max(1, page) - 1) * PAGE_SIZE).take(PAGE_SIZE).getMany();
        return this.toListItems(minutes);
    }

    /**
     * Listado del panel de administración, con búsqueda (número, contenido, autor), filtros y total para paginar.
     * status: finished = finalizadas; drafts = borradores propios; all = además las por calificar (administradores).
     */
    async adminList(viewer: MinuteViewer, query: AdminMinutesQuery) {
        const page = Math.max(1, query.page ?? 1);
        const limit = Math.min(Math.max(1, query.limit ?? 20), 100);
        const qb = this.visibleTo(viewer, query.status ?? 'all');
        if (query.clientId) qb.andWhere('minute.recapClientId = :clientId', { clientId: Number(query.clientId) });
        if (query.projectId) qb.andWhere('minute.recapProjectId = :projectId', { projectId: Number(query.projectId) });
        const term = query.search?.trim();
        if (term) {
            qb.andWhere(new Brackets((w) => {
                w.where('minute.description ILIKE :term', { term: `%${term}%` })
                    .orWhere("CONCAT(minute.authorFirstName, ' ', minute.authorLastName) ILIKE :term", { term: `%${term}%` })
                    .orWhere('minute.authorEmail ILIKE :term', { term: `%${term.toLowerCase()}%` });
                if (/^\d+$/.test(term)) w.orWhere('minute.number = :number', { number: Number(term) });
            }));
        }
        const [minutes, total] = await qb.orderBy('minute.recapCreatedAt', 'DESC').addOrderBy('minute.recapId', 'DESC')
            .skip((page - 1) * limit).take(limit).getManyAndCount();
        return { items: await this.toListItems(minutes), total, page, limit };
    }

    /** Las actas que este usuario puede ver, según las reglas de la clase. */
    private visibleTo(viewer: MinuteViewer, status: 'all' | 'finished' | 'drafts'): SelectQueryBuilder<Minute> {
        const email = viewer.email.toLowerCase();
        const qb = this.minuteRepository.createQueryBuilder('minute');
        const ownDrafts = (w: WhereExpressionBuilder) =>
            w.where('minute.authorEmail = :email AND minute.state IN (:...draftStates)', { email, draftStates: DRAFT_STATES });
        const others = (w: WhereExpressionBuilder) => {
            if (viewer.isAdmin) {
                // El filtro "finalizadas" deja fuera las que están por calificar.
                return status === 'finished'
                    ? w.where('minute.state = :finished', { finished: FINISHED })
                    : w.where('minute.state IN (:...adminStates)', { adminStates: ADMIN_STATES });
            }
            // Las propias (cualquier estado que no sea borrador) y las finalizadas de sus proyectos.
            return w.where(new Brackets((x) => x
                .where('minute.authorEmail = :email AND minute.state NOT IN (:...draftStates)', { email, draftStates: DRAFT_STATES })
                .orWhere(`minute.state = :finished AND minute.recapProjectId IN (${MEMBER_PROJECTS})`, { finished: FINISHED, email })));
        };
        if (status === 'drafts') return qb.where(new Brackets(ownDrafts));
        if (status === 'finished') return qb.where(new Brackets(others));
        return qb.where(new Brackets((w) => w.where(new Brackets(others)).orWhere(new Brackets(ownDrafts))));
    }

    /** Los clientes y proyectos locales ya están importados (los catálogos se pueden leer de aquí). */
    async catalogsReady(): Promise<boolean> {
        const keys = await this.stateRepository.find({ where: [{ key: CLIENTS_CURSOR_KEY }, { key: PROJECTS_SYNCED_KEY }] });
        return keys.filter((state) => !!state.value).length === 2;
    }

    /** Igual que ms_clients: clientes habilitados, por nombre. */
    async clientsCatalog() {
        const clients = await this.clientRepository.find({ where: { isActive: true, removedFromRecap: false } });
        return clients.sort(byBinaryName).map((c) => this.clientFields(c));
    }

    /** Igual que ms_projects: proyectos habilitados (opcionalmente de un cliente), por nombre. */
    async projectsCatalog(clientRecapId?: string) {
        const qb = this.projectRepository.createQueryBuilder('project').innerJoinAndSelect('project.client', 'client')
            .where('project.isActive = true AND project.removedFromRecap = false');
        if (clientRecapId) qb.andWhere('client.recapId = :clientRecapId', { clientRecapId: Number(clientRecapId) });
        const projects = await qb.getMany();
        return projects.sort(byBinaryName).map((p) => this.projectFields(p));
    }

    private async toListItems(minutes: Minute[]) {
        const [clients, projects, employees] = await Promise.all([
            this.clientsByRecapId(minutes.map((m) => m.recapClientId)),
            this.projectsByRecapId(minutes.map((m) => m.recapProjectId)),
            this.employeesByEmail(minutes.map((m) => m.authorEmail)),
        ]);
        return minutes.map((minute) => ({
            Contac: this.contacFields(minute),
            User: this.userFields(this.author(minute), employees),
            Client: this.clientFields(clients.get(minute.recapClientId ?? 0)),
            Project: this.projectFields(projects.get(minute.recapProjectId ?? 0)),
        }));
    }

    async detail(viewer: MinuteViewer, recapId: string) {
        const minute = await this.minuteRepository.findOne({ where: { recapId: Number(recapId) } });
        if (!minute || !(await this.canView(viewer, minute))) {
            throw new NotFoundException('Acta no encontrada');
        }
        const isOwner = minute.authorEmail === viewer.email.toLowerCase();
        if (minute.hasPassword && !isOwner && !viewer.isAdmin) {
            throw new ForbiddenException('El acta está protegida con contraseña');
        }

        const [attendees, commitments, attachments, clients, projects] = await Promise.all([
            this.attendeeRepository.find({ where: { minuteId: minute.id }, order: { recapId: 'ASC' } }),
            this.commitmentRepository.find({ where: { minuteId: minute.id }, order: { recapId: 'ASC' } }),
            this.attachmentRepository.find({ where: { minuteId: minute.id } }),
            this.clientsByRecapId([minute.recapClientId]),
            this.projectsByRecapId([minute.recapProjectId]),
        ]);
        const employees = await this.employeesByEmail([minute.authorEmail, ...attendees.map((a) => a.email), ...commitments.map((c) => c.email)]);
        const byRecapId = (a: MinuteAttachment, b: MinuteAttachment) => Number(a.recapId) - Number(b.recapId);

        return {
            Contac: this.contacFields(minute),
            User: this.userFields(this.author(minute), employees),
            Client: this.clientFields(clients.get(minute.recapClientId ?? 0)),
            Project: this.projectFields(projects.get(minute.recapProjectId ?? 0)),
            Commitment: commitments.map((c) => ({
                id: String(c.recapId),
                description: c.description,
                delivery_date: c.deliveryDate,
                finished_date: c.finishedDate,
                state: String(c.state),
                priority: c.priority === null ? null : String(c.priority),
                user_id: c.recapUserId === null ? null : String(c.recapUserId),
                User: this.userFields(c, employees),
            })),
            Assistant: attendees.map((a) => ({
                id: String(a.recapId),
                contac_id: String(minute.recapId),
                user_id: a.recapUserId === null ? null : String(a.recapUserId),
                type_user: a.typeUser === null ? null : String(a.typeUser),
                state: a.state === null ? null : String(a.state),
                User: this.userFields(a, employees),
            })),
            Images: attachments.filter((f) => f.type === 'image').sort(byRecapId).map((f) => ({ id: String(f.recapId), url: f.url })),
            Documents: attachments.filter((f) => f.type === 'document').sort(byRecapId).map((f) => ({ id: String(f.recapId), url: f.url })),
        };
    }

    private async canView(viewer: MinuteViewer, minute: Minute): Promise<boolean> {
        if (minute.authorEmail === viewer.email.toLowerCase()) return true;
        if (DRAFT_STATES.includes(minute.state)) return false;
        if (viewer.isAdmin) return ADMIN_STATES.includes(minute.state);
        if (minute.state !== FINISHED || !minute.recapProjectId) return false;
        const [row] = await this.minuteRepository.query(
            `SELECT 1 AS ok FROM projects p JOIN project_members m ON m.project_id = p.id
             WHERE p.recap_id = $1 AND p.removed_from_recap = false AND LOWER(m.email) = $2 LIMIT 1`,
            [minute.recapProjectId, viewer.email.toLowerCase()],
        );
        return !!row;
    }

    private contacFields(m: Minute) {
        return {
            id: String(m.recapId),
            description: m.description,
            number: String(m.number),
            start_date: m.startDate,
            end_date: m.endDate,
            duration: m.duration,
            state: String(m.state),
            client_id: String(m.recapClientId ?? 0),
            project_id: String(m.recapProjectId ?? 0),
            user_id: String(m.authorRecapUserId),
            copies: m.copies,
            created: m.recapCreatedAt,
            modified: m.recapModifiedAt,
            has_password: m.hasPassword,
        };
    }

    private author(m: Minute): Person {
        return { recapUserId: m.authorRecapUserId, email: m.authorEmail, firstName: m.authorFirstName, lastName: m.authorLastName, img: m.authorImg };
    }

    private userFields(p: Person, employees: Map<string, string>) {
        if (!p.recapUserId && !p.email) return {};
        return {
            id: p.recapUserId === null ? null : String(p.recapUserId),
            firstname: p.firstName,
            lastname: p.lastName,
            email: p.email,
            img: p.img,
            employee_id: employees.get(p.email) ?? null,
        };
    }

    private clientFields(client?: Client) {
        // Sin cliente (borradores): recapmeeting devuelve los campos en null.
        return client ? { id: String(client.recapId), name: client.name, img: client.logoFile } : { id: null, name: null, img: null };
    }

    private projectFields(project?: Project & { client?: Client }) {
        return project
            ? { id: String(project.recapId), name: project.name, img: project.logoFile, client_id: project.client ? String(project.client.recapId) : null }
            : { id: null, name: null, img: null, client_id: null };
    }

    private async clientsByRecapId(ids: Array<number | null>): Promise<Map<number, Client>> {
        const unique = [...new Set(ids.filter((id): id is number => !!id))];
        if (unique.length === 0) return new Map();
        const clients = await this.clientRepository.find({ where: { recapId: In(unique) } });
        return new Map(clients.map((c) => [c.recapId, c]));
    }

    private async projectsByRecapId(ids: Array<number | null>): Promise<Map<number, Project>> {
        const unique = [...new Set(ids.filter((id): id is number => !!id))];
        if (unique.length === 0) return new Map();
        const projects = await this.projectRepository.find({ where: { recapId: In(unique) }, relations: { client: true } });
        return new Map(projects.map((p) => [p.recapId, p]));
    }

    /**
     * Empleado de My Strategee por correo (corporativo, personal o el de su usuario). Se calcula en cada
     * consulta: un empleado registrado después queda ligado a sus actas sin esperar la sincronización.
     */
    private async employeesByEmail(emails: string[]): Promise<Map<string, string>> {
        const unique = [...new Set(emails.map((e) => (e ?? '').toLowerCase()).filter(Boolean))];
        if (unique.length === 0) return new Map();
        const rows = await this.employeeRepository.createQueryBuilder('employee')
            .leftJoin('employee.user', 'user')
            .select(['employee.id', 'employee.corporateEmail', 'employee.personalEmail', 'user.email'])
            .where('LOWER(employee.corporateEmail) IN (:...emails)', { emails: unique })
            .orWhere('LOWER(employee.personalEmail) IN (:...emails)', { emails: unique })
            .orWhere('LOWER(user.email) IN (:...emails)', { emails: unique })
            .getMany();
        const out = new Map<string, string>();
        // El correo corporativo tiene prioridad sobre el personal y el del usuario.
        for (const key of ['user', 'personalEmail', 'corporateEmail'] as const) {
            for (const employee of rows) {
                const value = key === 'user' ? employee.user?.email : employee[key];
                const email = (value ?? '').toLowerCase();
                if (email && unique.includes(email)) out.set(email, employee.id);
            }
        }
        return out;
    }
}

/**
 * En recapmeeting los nombres usan collation binaria (utf8mb3_bin): ORDER BY name compara bytes, así que las
 * mayúsculas van antes que las minúsculas. Comparar por punto de código reproduce ese orden.
 */
function byBinaryName(a: { name: string; recapId: number }, b: { name: string; recapId: number }): number {
    // Con nombres iguales, recapmeeting los devuelve por id.
    return a.name < b.name ? -1 : a.name > b.name ? 1 : a.recapId - b.recapId;
}
