import { withInsertQueryBuilder } from '../recap/testing/insert-query-builder.mock';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ProjectsService, RecapProjectRow } from './projects.service';
import { ProjectMembersService, RecapProjectMemberRow } from './project-members.service';
import { ProjectsSyncService, PROJECTS_SYNCED_KEY } from './projects-sync.service';
import { CreateProjectDto, UpdateProjectDto } from './dto/project.dto';
import { ProjectMemberType } from './entities/project-member.entity';

const projectRow = (o: Partial<RecapProjectRow> = {}): RecapProjectRow => ({
    id: '181', name: 'Proyecto', description: 'Desc', number: '5', img: 'Project_a.png', img_url: 'http://r/files/Project/Project_a.png',
    state: '1', client_id: '75', user_id: '436', email_copies: 'a@b.co,c@d.co', created: '2026-12-07 07:00:53',
    modified: '2026-12-07 07:00:53', minutes_count: '0', ...o,
});

const memberRow = (o: Partial<RecapProjectMemberRow> = {}): RecapProjectMemberRow => ({
    id: '2452', project_id: '181', user_id: '437', email: 'johan@strategee.us', firstname: 'Johan', lastname: 'Diaz',
    account_state: '1', img_url: null, type: ProjectMemberType.COLLABORATOR, active: true, ...o,
});

const plainRepo = () => ({ create: (d: any) => ({ ...d }) });

describe('ProjectsService', () => {
    function build() {
        const store: any[] = [];
        const projectRepo = withInsertQueryBuilder({
            ...plainRepo(),
            find: jest.fn(async () => store),
            insert: jest.fn(async (rows: any[]) => { store.push(...rows); }),
            save: jest.fn(async (x: any) => { if (!Array.isArray(x) && !store.includes(x)) store.push(x); return x; }),
            findOne: jest.fn(async ({ where }: any) => store.find((p) => (where.id ? p.id === where.id : p.recapId === where.recapId)) ?? null),
            update: jest.fn(),
        });
        const clientRepo = { findOne: jest.fn(async () => ({ id: 'c75', recapId: 75 })) };
        const clients = { findOne: jest.fn(async (id: string) => ({ id, recapId: id === 'c75' ? 75 : 80 })) };
        const recap = { callMultipart: jest.fn() };
        const memberRepo = { ...plainRepo(), save: jest.fn(async (x: any) => x) };
        return { service: new ProjectsService(projectRepo as any, clientRepo as any, memberRepo as any, clients as any, recap as any), projectRepo, memberRepo, recap, store };
    }

    it('copia los campos de recapmeeting', () => {
        const { service } = build();
        const { entity, outcome } = service.diff(projectRow({ minutes_count: '3', state: '0' }), 'c75', null);
        expect(outcome).toBe('created');
        expect(entity).toMatchObject({
            recapId: 181, clientId: 'c75', startNumber: 5, minutesCount: 3, isActive: false,
            emailCopies: 'a@b.co,c@d.co', recapUserId: 436, logoFile: 'Project_a.png',
        });
    });

    it('detecta cambios en cualquier campo, no solo en "modified" (el número de actas cambia sin tocar el proyecto)', () => {
        const { service } = build();
        const current = service.diff(projectRow(), 'c75', null).entity;
        expect(service.diff(projectRow(), 'c75', { ...current }).outcome).toBe('unchanged');
        expect(service.diff(projectRow({ minutes_count: '1' }), 'c75', { ...current }).outcome).toBe('updated');
        expect(service.diff(projectRow(), 'c80', { ...current }).outcome).toBe('updated');
    });

    it('en bloque omite proyectos de clientes que aún no se importan', async () => {
        const { service, projectRepo } = build();
        const result = await service.upsertRecapRows([projectRow(), projectRow({ id: '9', client_id: '999' })], new Map([[75, 'c75']]));
        expect(result).toEqual({ created: 1, updated: 0, skipped: 1 });
        expect(projectRepo.insert).toHaveBeenCalledTimes(1);
    });

    it('envía a recapmeeting el id del cliente de recapmeeting y las copias separadas por coma', async () => {
        const { service, recap } = build();
        recap.callMultipart.mockResolvedValue(projectRow());
        await service.create('admin@strategee.us', { clientId: 'c75', name: 'P', description: 'D', startNumber: 3, emailCopies: ['a@b.co', 'c@d.co'] },
            { buffer: Buffer.from('x'), mimetype: 'image/png', originalname: 'logo.png' });
        const form: FormData = recap.callMultipart.mock.calls[0][1];
        expect(recap.callMultipart.mock.calls[0][0]).toBe('ms_save_project');
        expect(form.get('client_id')).toBe('75');
        expect(form.get('number')).toBe('3');
        expect(form.get('email_copies')).toBe('a@b.co,c@d.co');
        expect(form.has('project_id')).toBe(false);
    });

    it('al crear guarda de inmediato los miembros iniciales que devuelve recapmeeting (el creador)', async () => {
        const { service, recap, memberRepo } = build();
        recap.callMultipart.mockResolvedValue({ ...projectRow(), members: [memberRow({ id: '50', user_id: '436' })] });
        const project = await service.create('a@b.co', { clientId: 'c75', name: 'P', description: 'D' },
            { buffer: Buffer.from('x'), mimetype: 'image/png', originalname: 'logo.png' });
        expect(memberRepo.save).toHaveBeenCalledWith([expect.objectContaining({ projectId: project.id, recapUserId: 436, recapId: 50 })]);
    });

    it('al editar conserva el cliente actual si no se cambia', async () => {
        const { service, recap, store } = build();
        store.push({ ...service.diff(projectRow(), 'c75', null).entity, id: 'p1', client: { recapId: 75 } });
        recap.callMultipart.mockResolvedValue(projectRow({ name: 'Nuevo' }));
        await service.update('a@b.co', 'p1', { name: 'Nuevo' });
        const form: FormData = recap.callMultipart.mock.calls[0][1];
        expect(form.get('project_id')).toBe('181');
        expect(form.get('client_id')).toBe('75');
        expect(form.has('number')).toBe(false);
        expect(form.has('email_copies')).toBe(false);
    });
});

describe('ProjectMembersService', () => {
    function build(creator = 436) {
        const store: any[] = [];
        const memberRepo = {
            ...plainRepo(),
            find: jest.fn(async () => store),
            findOne: jest.fn(async ({ where }: any) => store.find((m) => Object.entries(where).every(([k, v]) => m[k] === v)) ?? null),
            save: jest.fn(async (m: any) => { if (!store.includes(m)) store.push(m); return m; }),
            delete: jest.fn(async () => undefined),
        };
        const projects = { findOne: jest.fn(async () => ({ id: 'p1', recapId: 181, recapUserId: creator })) };
        const recap = { call: jest.fn() };
        return { service: new ProjectMembersService(memberRepo as any, projects as any, recap as any), memberRepo, recap, store };
    }

    it('lista primero al creador y lo marca', async () => {
        const { service, store } = build();
        store.push(service.diff(memberRow(), 'p1', null).entity, service.diff(memberRow({ id: '1', user_id: '436', firstname: 'Mateo' }), 'p1', null).entity);
        const list = await service.list('p1');
        expect(list.map((m) => [m.recapUserId, m.isCreator])).toEqual([[436, true], [437, false]]);
    });

    it('no permite quitar al creador y no llama a recapmeeting', async () => {
        const { service, store, recap } = build();
        const creator = service.diff(memberRow({ user_id: '436' }), 'p1', null).entity;
        store.push(creator);
        await expect(service.remove('a@b.co', 'p1', creator.id)).rejects.toBeInstanceOf(ConflictException);
        expect(recap.call).not.toHaveBeenCalled();
    });

    it('quita en recapmeeting por user_id y luego localmente', async () => {
        const { service, store, recap, memberRepo } = build();
        const member = service.diff(memberRow(), 'p1', null).entity;
        store.push(member);
        recap.call.mockResolvedValue({});
        await service.remove('a@b.co', 'p1', member.id);
        expect(recap.call).toHaveBeenCalledWith('ms_remove_project_member', 'a@b.co', { project_id: 181, user_id: 437 });
        expect(memberRepo.delete).toHaveBeenCalledWith({ projectId: 'p1', recapUserId: 437 });
    });

    it('404 si el miembro es de otro proyecto', async () => {
        const { service } = build();
        await expect(service.remove('a@b.co', 'p1', 'nope')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('agrega con los ids de usuario de recapmeeting y guarda la respuesta', async () => {
        const { service, recap, store } = build();
        recap.call.mockResolvedValue([memberRow(), memberRow({ id: '2453', user_id: '2604', type: ProjectMemberType.EXTERNAL, firstname: '', lastname: '' })]);
        const added = await service.add('a@b.co', 'p1', { userIds: [437, 2604] });
        expect(recap.call).toHaveBeenCalledWith('ms_add_project_members', 'a@b.co', { project_id: 181, user_ids: [437, 2604] });
        expect(added.map((m) => m.type)).toEqual(['collaborator', 'external']);
        expect(store).toHaveLength(2);
    });
});

describe('ProjectsSyncService', () => {
    function build(projectPages: RecapProjectRow[][], members: RecapProjectMemberRow[], localMembers: any[] = []) {
        const calls: string[] = [];
        const state: Record<string, string> = {};
        const stateRepo = { findOne: jest.fn(async ({ where }: any) => (state[where.key] ? { value: state[where.key] } : null)), save: jest.fn(async (s: any) => { state[s.key] = s.value; }) };
        const clientRepo = { find: jest.fn(async () => [{ id: 'c75', recapId: 75 }]) };
        const projectRepo = { find: jest.fn(async () => [{ id: 'p1', recapId: 181 }]) };
        const memberRepo = withInsertQueryBuilder({
            find: jest.fn(async () => localMembers),
            delete: jest.fn(async () => { calls.push('delete'); }),
            insert: jest.fn(async () => { calls.push('insert'); }),
            save: jest.fn(async (x: any) => x),
        });
        const recap = {
            call: jest.fn(async (endpoint: string, _u: any, params: any) =>
                endpoint === 'ms_sync_projects' ? projectPages[params.page - 1] ?? [] : members),
        };
        const projects = {
            upsertRecapRows: jest.fn(async (rows: any[]) => ({ created: rows.length, updated: 0, skipped: 0 })),
            markMissingAsRemoved: jest.fn(async () => 0),
        };
        const membersService = new ProjectMembersService(plainRepo() as any, {} as any, {} as any);
        const service = new ProjectsSyncService(stateRepo as any, clientRepo as any, projectRepo as any, memberRepo as any, recap as any,
            projects as any, membersService, { isInitialized: jest.fn() } as any);
        return { service, state, calls, memberRepo, projects, recap };
    }

    it('importa proyectos de varias páginas, sus miembros y marca la importación como hecha', async () => {
        const page1 = Array.from({ length: 100 }, (_, i) => projectRow({ id: String(i + 1) }));
        const { service, state, projects, memberRepo } = build([page1, [projectRow({ id: '181' })]], [memberRow(), memberRow({ id: '9', project_id: '999' })]);
        const result = await service.sync();
        expect(projects.upsertRecapRows.mock.calls[0][0]).toHaveLength(101);
        expect(result?.members).toMatchObject({ created: 1, skipped: 1 });
        expect(memberRepo.insert).toHaveBeenCalledTimes(1);
        expect(state[PROJECTS_SYNCED_KEY]).toBeDefined();
    });

    it('borra antes de insertar: un usuario quitado y vuelto a agregar trae otro id', async () => {
        const { service, calls } = build([[projectRow()]], [memberRow({ id: '3000' })], [
            { id: 'm-old', projectId: 'p1', recapUserId: 999, recapId: 1 },
        ]);
        await service.sync();
        expect(calls).toEqual(['delete', 'insert']);
    });

    it('no borra nada si recapmeeting devuelve listas vacías', async () => {
        const { service, memberRepo, projects } = build([[]], [], [{ id: 'm', projectId: 'p1', recapUserId: 1, recapId: 1 }]);
        await service.sync();
        expect(memberRepo.delete).not.toHaveBeenCalled();
        expect(projects.markMissingAsRemoved).not.toHaveBeenCalled();
    });
});

describe('DTOs de proyectos', () => {
    const parse = <T>(cls: new () => T, plain: object) => plainToInstance(cls, plain, { enableImplicitConversion: true });

    it('convierte las copias de texto a lista y valida correos', async () => {
        const dto = parse(CreateProjectDto, { clientId: '6d2ab2a2-080d-4647-8243-8bab2b41a805', name: 'P', description: 'D', emailCopies: ' A@b.co , c@d.co ' });
        expect(dto.emailCopies).toEqual(['a@b.co', 'c@d.co']);
        expect(await validate(dto)).toHaveLength(0);
        const bad = parse(CreateProjectDto, { clientId: '6d2ab2a2-080d-4647-8243-8bab2b41a805', name: 'P', description: 'D', emailCopies: 'malo' });
        expect((await validate(bad)).map((e) => e.property)).toEqual(['emailCopies']);
    });

    it('rechaza número inicial menor a 1 y acepta lista de copias vacía (borra las copias)', async () => {
        const errors = await validate(parse(UpdateProjectDto, { startNumber: '0' }));
        expect(errors.map((e) => e.property)).toEqual(['startNumber']);
        const empty = parse(UpdateProjectDto, { emailCopies: '' });
        expect(empty.emailCopies).toEqual([]);
        expect(await validate(empty)).toHaveLength(0);
    });

    it('lee isActive="false" del formulario multipart', () => {
        expect(parse(UpdateProjectDto, { isActive: 'false' }).isActive).toBe(false);
    });
});
