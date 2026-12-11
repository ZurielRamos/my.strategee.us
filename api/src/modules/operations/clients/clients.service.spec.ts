import { withInsertQueryBuilder } from '../recap/testing/insert-query-builder.mock';
import { NotFoundException } from '@nestjs/common';
import { ClientsService, RecapClientRow } from './clients.service';
import { ClientsSyncService, CLIENTS_CURSOR_KEY } from './clients-sync.service';

const row = (overrides: Partial<RecapClientRow> = {}): RecapClientRow => ({
    id: '7',
    name: 'Acme',
    description: 'Cliente de prueba',
    img: 'Client_abc.png',
    img_url: 'https://recapmeeting.com/files/Client/Client_abc.png',
    state: '1',
    user_id: '396',
    email_copies: null,
    created: '2024-01-01 10:00:00',
    modified: '2024-02-01 10:00:00',
    ...overrides,
});

function buildRepository() {
    const store: any[] = [];
    return withInsertQueryBuilder({
        store,
        findOne: jest.fn(async ({ where }: any) =>
            store.find((c) => Object.entries(where).every(([k, v]) => c[k] === v)) ?? null),
        find: jest.fn(async ({ where }: any) =>
            store.filter((c) => Object.entries(where).every(([k, v]: [string, any]) =>
                v && typeof v === 'object' && '_value' in v ? v._value.includes(c[k]) : c[k] === v))),
        insert: jest.fn(async (rows: any[]) => { store.push(...rows); }),
        create: jest.fn((data: any) => ({ ...data })),
        save: jest.fn(async (data: any) => {
            for (const item of Array.isArray(data) ? data : [data]) {
                if (!store.includes(item)) {
                    item.id = item.id ?? `uuid-${store.length + 1}`;
                    store.push(item);
                }
            }
            return data;
        }),
        update: jest.fn(async (ids: string[], patch: any) => {
            store.filter((c) => ids.includes(c.id)).forEach((c) => Object.assign(c, patch));
        }),
    });
}

describe('ClientsService', () => {
    let repo: ReturnType<typeof buildRepository>;
    let recap: { call: jest.Mock; callMultipart: jest.Mock };
    let service: ClientsService;

    beforeEach(() => {
        repo = buildRepository();
        recap = { call: jest.fn(), callMultipart: jest.fn() };
        service = new ClientsService(repo as any, recap as any);
    });

    it('copia los campos de recapmeeting al crear', async () => {
        const { client, outcome } = await service.upsertRecapRow(row());
        expect(outcome).toBe('created');
        expect(client).toMatchObject({
            recapId: 7, name: 'Acme', logoFile: 'Client_abc.png', isActive: true,
            recapUserId: 396, recapModifiedAt: '2024-02-01 10:00:00', removedFromRecap: false,
        });
    });

    it('no toca la fila si "modified" no cambió y la actualiza si cambió', async () => {
        await service.upsertRecapRow(row());
        expect((await service.upsertRecapRow(row())).outcome).toBe('unchanged');
        const changed = await service.upsertRecapRow(row({ name: 'Acme SAS', state: '0', modified: '2024-03-01 09:00:00' }));
        expect(changed.outcome).toBe('updated');
        expect(changed.client).toMatchObject({ name: 'Acme SAS', isActive: false });
        expect(repo.store).toHaveLength(1);
    });

    it('rehabilita un cliente que reaparece en recapmeeting', async () => {
        await service.upsertRecapRow(row());
        await service.markMissingAsRemoved([]);
        expect(repo.store[0].removedFromRecap).toBe(true);
        const back = await service.upsertRecapRow(row());
        expect(back.outcome).toBe('updated');
        expect(back.client.removedFromRecap).toBe(false);
    });

    it('marca como eliminados solo los que ya no están en recapmeeting', async () => {
        await service.upsertRecapRow(row({ id: '1' }));
        await service.upsertRecapRow(row({ id: '2', name: 'Otro' }));
        expect(await service.markMissingAsRemoved([2])).toBe(1);
        expect(repo.store.map((c) => c.removedFromRecap)).toEqual([true, false]);
    });

    it('envía a recapmeeting el formulario multipart y guarda la respuesta', async () => {
        recap.callMultipart.mockResolvedValue(row({ id: '9', name: 'Nuevo' }));
        const created = await service.create('admin@strategee.us', { name: 'Nuevo', description: 'Desc', isActive: false }, {
            buffer: Buffer.from('x'), mimetype: 'image/png', originalname: 'logo.png',
        });
        const [endpoint, form] = recap.callMultipart.mock.calls[0];
        expect(endpoint).toBe('ms_save_client');
        expect(form.get('user_email')).toBe('admin@strategee.us');
        expect(form.get('state')).toBe('0');
        expect(form.has('client_id')).toBe(false);
        expect((form.get('img') as File).name).toBe('logo.png');
        expect(created.recapId).toBe(9);
    });

    it('al editar envía el client_id de recapmeeting y omite lo que no cambia', async () => {
        await service.upsertRecapRow(row());
        recap.callMultipart.mockResolvedValue(row({ name: 'Renombrado', modified: '2024-04-01 00:00:00' }));
        await service.update('admin@strategee.us', repo.store[0].id, { name: 'Renombrado' });
        const form: FormData = recap.callMultipart.mock.calls[0][1];
        expect(form.get('client_id')).toBe('7');
        expect(form.get('name')).toBe('Renombrado');
        expect(form.has('description')).toBe(false);
        expect(form.has('img')).toBe(false);
    });

    it('escribe en bloque: un INSERT para las nuevas y solo actualiza las que cambiaron', async () => {
        await service.upsertRecapRow(row({ id: '1' }));
        repo.save.mockClear();
        const result = await service.upsertRecapRows([
            row({ id: '1' }),
            row({ id: '2', name: 'Dos' }),
            row({ id: '3', name: 'Tres' }),
        ]);
        expect(result).toEqual({ created: 2, updated: 0 });
        expect(repo.insert).toHaveBeenCalledTimes(1);
        expect(repo.insert.mock.calls[0][0]).toHaveLength(2);
        expect(repo.save).not.toHaveBeenCalled();
        const again = await service.upsertRecapRows([row({ id: '2', name: 'Dos SAS', modified: '2025-01-01 00:00:00' })]);
        expect(again).toEqual({ created: 0, updated: 1 });
        // Las actualizaciones en bloque no disparan la auditoría (una fila en audit_logs por fila sincronizada).
        expect(repo.save).toHaveBeenLastCalledWith(expect.any(Array), { chunk: 200, listeners: false });
        expect(repo.store.find((c) => c.recapId === 2).name).toBe('Dos SAS');
    });

    it('divide los INSERT en bloques de 200', async () => {
        await service.upsertRecapRows(Array.from({ length: 450 }, (_, i) => row({ id: String(i + 1) })));
        expect(repo.insert.mock.calls.map((c: any[]) => c[0].length)).toEqual([200, 200, 50]);
    });

    it('lanza 404 si el cliente no existe localmente', async () => {
        await expect(service.update('a@b.c', 'nope', { name: 'x' })).rejects.toBeInstanceOf(NotFoundException);
    });
});

describe('ClientsSyncService', () => {
    function build(pages: RecapClientRow[][], ids: string[]) {
        const state: Record<string, string> = {};
        const stateRepo = {
            findOne: jest.fn(async ({ where }: any) => (state[where.key] ? { key: where.key, value: state[where.key] } : null)),
            save: jest.fn(async (s: any) => { state[s.key] = s.value; }),
        };
        const clients = {
            upsertRecapRows: jest.fn(async (rows: any[]) => ({ created: rows.length, updated: 0 })),
            markMissingAsRemoved: jest.fn(async () => 2),
        };
        const recap = {
            call: jest.fn(async (_e: string, _u: any, params: any) => (params.only_ids ? ids : pages[params.page - 1] ?? [])),
        };
        const members = { sync: jest.fn(async () => ({ created: 1, updated: 0, removed: 0, skipped: 0 })) };
        return { service: new ClientsSyncService(stateRepo as any, recap as any, clients as any, members as any, { emit: jest.fn() } as any), state, clients, recap, members };
    }

    it('importa todo sin cursor, guarda el mayor "modified" y marca eliminados', async () => {
        const { service, state, clients, recap, members } = build([[row({ id: '1', modified: '2024-01-01 00:00:00' }), row({ id: '2', modified: '2024-05-05 00:00:00' })]], ['1', '2']);
        const result = await service.sync();
        expect(result).toMatchObject({ created: 2, updated: 0, removed: 2 });
        expect(result?.members).toEqual({ created: 1, updated: 0, removed: 0, skipped: 0 });
        expect(members.sync).toHaveBeenCalledTimes(1);
        expect(state[CLIENTS_CURSOR_KEY]).toBe('2024-05-05 00:00:00');
        expect(recap.call.mock.calls[0][2]).toMatchObject({ page: 1 });
        expect(clients.markMissingAsRemoved).toHaveBeenCalledWith([1, 2]);
    });

    it('usa el cursor en las siguientes ejecuciones y full lo ignora', async () => {
        const { service, state, recap } = build([[]], ['1']);
        state[CLIENTS_CURSOR_KEY] = '2024-05-05 00:00:00';
        await service.sync();
        expect(recap.call.mock.calls[0][2].modified_since).toBe('2024-05-05 00:00:00');
        await service.sync(true);
        expect(recap.call.mock.calls[2][2].modified_since).toBeUndefined();
    });

    it('recorre varias páginas de 100', async () => {
        const full = Array.from({ length: 100 }, (_, i) => row({ id: String(i + 1) }));
        const { service, recap } = build([full, [row({ id: '101' })]], ['1']);
        await service.sync();
        const pageCalls = recap.call.mock.calls.filter((c: any[]) => !c[2].only_ids);
        expect(pageCalls).toHaveLength(2);
    });

    it('no marca eliminados si recapmeeting devuelve una lista de ids vacía', async () => {
        const { service, clients } = build([[]], []);
        await service.sync();
        expect(clients.markMissingAsRemoved).not.toHaveBeenCalled();
    });
});
