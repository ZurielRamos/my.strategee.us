import { withInsertQueryBuilder } from '../../recap/testing/insert-query-builder.mock';
import { NotFoundException } from '@nestjs/common';
import { ClientMembersService, RecapMemberRow } from './client-members.service';
import { ClientMembersSyncService, MEMBERS_SYNCED_KEY } from './client-members-sync.service';
import { AddClientMembersDto } from './dto/client-member.dto';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

const row = (overrides: Partial<RecapMemberRow> = {}): RecapMemberRow => ({
    id: '564',
    client_id: '91',
    user_id: '2754',
    own_user_id: '436',
    state: '1',
    user_state: '0',
    email: 'ana@cliente.test',
    firstname: '',
    lastname: '',
    telephone: null,
    account_state: '0',
    img_url: null,
    ...overrides,
});

function buildRepository() {
    const store: any[] = [];
    return {
        store,
        findOne: jest.fn(async ({ where }: any) => store.find((m) => Object.entries(where).every(([k, v]) => m[k] === v)) ?? null),
        find: jest.fn(async (options?: any) => store.filter((m) => !options?.where || Object.entries(options.where).every(([k, v]) => m[k] === v))),
        create: jest.fn((data: any) => ({ ...data })),
        save: jest.fn(async (data: any) => {
            if (!store.includes(data)) { data.id = data.id ?? `m-${store.length + 1}`; store.push(data); }
            return data;
        }),
        delete: jest.fn(async (criteria: any) => {
            const ids: string[] = typeof criteria === 'string' ? [criteria] : criteria.id?.value ?? criteria.id?._value ?? [];
            for (const id of ids) {
                const index = store.findIndex((m) => m.id === id);
                if (index >= 0) store.splice(index, 1);
            }
        }),
    };
}

describe('ClientMembersService', () => {
    let repo: ReturnType<typeof buildRepository>;
    let recap: { call: jest.Mock };
    let clients: { findOne: jest.Mock };
    let service: ClientMembersService;

    beforeEach(() => {
        repo = buildRepository();
        recap = { call: jest.fn() };
        clients = { findOne: jest.fn(async (id: string) => ({ id, recapId: 91 })) };
        service = new ClientMembersService(repo as any, clients as any, recap as any);
    });

    it('invita en recapmeeting con el id del cliente y guarda lo que devuelve', async () => {
        recap.call.mockResolvedValue([row(), row({ id: '565', user_id: '2755', email: 'luis@cliente.test' })]);
        const members = await service.add('admin@strategee.us', 'client-uuid', { emails: ['ana@cliente.test', 'luis@cliente.test'] });
        expect(recap.call).toHaveBeenCalledWith('ms_add_client_members', 'admin@strategee.us', { client_id: 91, emails: ['ana@cliente.test', 'luis@cliente.test'] }, 120_000);
        expect(members).toHaveLength(2);
        expect(members[0]).toMatchObject({ recapId: 564, clientId: 'client-uuid', status: 'pending', name: '' });
    });

    it('no guarda nada si recapmeeting rechaza la invitación', async () => {
        recap.call.mockRejectedValue(new Error('El usuario ya se encuentra registrado'));
        await expect(service.add('a@b.c', 'client-uuid', { emails: ['x@y.z'] })).rejects.toThrow('ya se encuentra registrado');
        expect(repo.store).toHaveLength(0);
    });

    it('calcula estado y nombre: pendiente, activo y deshabilitado', async () => {
        const pending = (await service.upsertRow(row(), 'c')).member;
        expect((pending as any).recapClientId).toBeUndefined();
        const active = (await service.upsertRow(row({ id: '2', account_state: '1', firstname: 'Ana', lastname: 'Gómez' }), 'c')).member;
        const disabled = (await service.upsertRow(row({ id: '3', account_state: '1', user_state: '1' }), 'c')).member;
        expect(service.toView(pending).status).toBe('pending');
        expect(service.toView(active)).toMatchObject({ status: 'active', name: 'Ana Gómez' });
        expect(service.toView(disabled).status).toBe('disabled');
    });

    it('detecta cambios: sin cambios no escribe, con cambios actualiza', async () => {
        await service.upsertRow(row(), 'c');
        const saves = repo.save.mock.calls.length;
        expect((await service.upsertRow(row(), 'c')).outcome).toBe('unchanged');
        expect(repo.save.mock.calls.length).toBe(saves);
        const changed = await service.upsertRow(row({ account_state: '1', firstname: 'Ana' }), 'c');
        expect(changed.outcome).toBe('updated');
        expect(repo.store).toHaveLength(1);
    });

    it('al quitar un miembro lo elimina en recapmeeting con su id y luego localmente', async () => {
        const { member } = await service.upsertRow(row(), 'c');
        recap.call.mockResolvedValue({ id: '564' });
        await service.remove('admin@strategee.us', 'c', member.id);
        expect(recap.call).toHaveBeenCalledWith('ms_remove_client_member', 'admin@strategee.us', { member_id: 564 }, 60_000);
        expect(repo.store).toHaveLength(0);
    });

    it('no quita a un miembro de otro cliente', async () => {
        const { member } = await service.upsertRow(row(), 'c');
        await expect(service.remove('a@b.c', 'otro-cliente', member.id)).rejects.toBeInstanceOf(NotFoundException);
        expect(recap.call).not.toHaveBeenCalled();
    });
});

describe('ClientMembersSyncService', () => {
    function build(rows: RecapMemberRow[], local: any[] = []) {
        const memberRepo = withInsertQueryBuilder({
            find: jest.fn(async () => local),
            insert: jest.fn(async () => undefined),
            save: jest.fn(async (x: any) => x),
            delete: jest.fn(async () => undefined),
        });
        const clientRepo = { find: jest.fn(async () => [{ id: 'c91', recapId: 91 }]) };
        const state: Record<string, string> = {};
        const stateRepo = { save: jest.fn(async (s: any) => { state[s.key] = s.value; }) };
        const recap = { call: jest.fn(async () => rows) };
        // diff real: usa el mismo servicio que la interfaz.
        const members = new ClientMembersService({ create: (d: any) => ({ ...d }) } as any, {} as any, {} as any);
        const service = new ClientMembersSyncService(memberRepo as any, clientRepo as any, stateRepo as any, recap as any, members);
        return { service, memberRepo, state };
    }

    it('importa en bloque los miembros de clientes ya importados y omite los demás', async () => {
        const { service, memberRepo, state } = build([row(), row({ id: '565' }), row({ id: '9', client_id: '999' })]);
        const result = await service.sync();
        expect(result).toMatchObject({ created: 2, updated: 0, skipped: 1 });
        expect(memberRepo.insert).toHaveBeenCalledTimes(1);
        expect(memberRepo.insert.mock.calls[0][0].map((m: any) => m.clientId)).toEqual(['c91', 'c91']);
        expect(state[MEMBERS_SYNCED_KEY]).toBeDefined();
    });

    it('solo actualiza los que cambiaron', async () => {
        const members = new ClientMembersService({ create: (d: any) => ({ ...d }) } as any, {} as any, {} as any);
        const current = members.diff(row(), 'c91', null).member;
        const { service, memberRepo } = build([row(), row({ id: '565', account_state: '1' })], [
            { ...current },
            { ...members.diff(row({ id: '565' }), 'c91', null).member },
        ]);
        const result = await service.sync();
        expect(result).toMatchObject({ created: 0, updated: 1 });
        expect(memberRepo.insert).not.toHaveBeenCalled();
        expect(memberRepo.save.mock.calls[0][0]).toHaveLength(1);
    });

    it('elimina los locales que ya no existen en recapmeeting', async () => {
        const { service, memberRepo } = build([row()], [{ id: 'a', recapId: 564, clientId: 'c91' }, { id: 'b', recapId: 777 }]);
        const result = await service.sync();
        expect(result.removed).toBe(1);
        expect(memberRepo.delete).toHaveBeenCalledTimes(1);
    });

    it('no elimina nada si recapmeeting devuelve una lista vacía', async () => {
        const { service, memberRepo } = build([], [{ id: 'a', recapId: 564 }]);
        await service.sync();
        expect(memberRepo.delete).not.toHaveBeenCalled();
    });
});

describe('AddClientMembersDto', () => {
    const parse = (plain: object) => plainToInstance(AddClientMembersDto, plain, { enableImplicitConversion: true });

    it('normaliza correos: minúsculas, sin espacios y acepta texto con comas', () => {
        expect(parse({ emails: [' Ana@Cliente.test ', 'luis@cliente.test'] }).emails).toEqual(['ana@cliente.test', 'luis@cliente.test']);
        expect(parse({ emails: 'a@b.co, c@d.co' }).emails).toEqual(['a@b.co', 'c@d.co']);
    });

    it('rechaza lista vacía, correos inválidos y más de 50', async () => {
        expect((await validate(parse({ emails: [] }))).length).toBe(1);
        expect((await validate(parse({ emails: ['no-es-correo'] }))).length).toBe(1);
        expect((await validate(parse({ emails: Array.from({ length: 51 }, (_, i) => `u${i}@x.co`) }))).length).toBe(1);
        expect(await validate(parse({ emails: ['ok@x.co'] }))).toHaveLength(0);
    });
});
