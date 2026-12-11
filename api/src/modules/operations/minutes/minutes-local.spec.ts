import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { hashOf, MinutesSyncService, RecapMinuteRow, toMinuteFields } from './minutes-sync.service';
import { MinutesStoreService } from './minutes-store.service';

const row = (contac: Record<string, any> = {}, extra: Partial<RecapMinuteRow> = {}): RecapMinuteRow => ({
    Contac: {
        id: '3427', description: '<p>Acta</p>', number: '8', start_date: '2026-12-03 07:10:00', end_date: '2026-12-03 08:00:00',
        duration: '00:50:00', state: '0', client_id: '5', project_id: '44', user_id: '2744', team_id: '5', copies: '',
        created: '2026-12-03 08:05:00', modified: '2026-12-03 08:05:00', has_password: false, approval: null, in_approval: null,
        was_sent: '1', user_edit: '0', ...contac,
    },
    User: { id: '2744', firstname: 'Diego', lastname: 'Flórez', email: 'Diego@Strategee.us', img: 'default.jpg' },
    Commitment: [], Assistant: [], Files: [], ...extra,
});

describe('toMinuteFields', () => {
    it('convierte cliente/proyecto 0 en null, conserva copies vacío y normaliza el correo del autor', () => {
        const f = toMinuteFields(row({ client_id: '0', project_id: '0', copies: '' }));
        expect(f).toMatchObject({ recapId: 3427, recapClientId: null, recapProjectId: null, copies: '', authorEmail: 'diego@strategee.us', wasSent: true, state: 0 });
        expect(toMinuteFields(row({ copies: null })).copies).toBeNull();
    });

    it('la huella cambia si cambia el contenido (incluido un compromiso) y no si es igual', () => {
        const base = row();
        expect(hashOf(base)).toBe(hashOf(row()));
        const withCommitment = row({}, { Commitment: [{ id: '1', state: '1', User: {} }] });
        expect(hashOf(withCommitment)).not.toBe(hashOf(base));
        expect(hashOf(row({}, { Commitment: [{ id: '1', state: '2', User: {} }] }))).not.toBe(hashOf(withCommitment));
    });
});

describe('MinutesSyncService.applyRows', () => {
    it('no escribe nada si la huella no cambió', async () => {
        const unchanged = row();
        const minuteRepository = { find: jest.fn(async () => [{ id: 'm1', recapId: 3427, syncHash: hashOf(unchanged) }]) };
        const dataSource = { transaction: jest.fn() };
        const service = new MinutesSyncService(dataSource as any, minuteRepository as any, {} as any, {} as any, {} as any);
        expect(await service.applyRows([unchanged])).toEqual({ created: 0, updated: 0 });
        expect(dataSource.transaction).not.toHaveBeenCalled();
    });
});

describe('MinutesStoreService.detail (reglas de visibilidad)', () => {
    function build(minute: any, memberOfProject = false) {
        const empty = { find: jest.fn(async () => []) };
        const employees = { createQueryBuilder: () => { const qb: any = { leftJoin: () => qb, select: () => qb, where: () => qb, orWhere: () => qb, getMany: async () => [] }; return qb; } };
        const minutes = { findOne: jest.fn(async () => minute), query: jest.fn(async () => (memberOfProject ? [{ ok: 1 }] : [])) };
        return new MinutesStoreService(minutes as any, empty as any, empty as any, empty as any, empty as any, empty as any, employees as any, {} as any);
    }
    const minute = (o: any = {}) => ({ id: 'm1', recapId: 10, state: 0, authorEmail: 'autor@strategee.us', hasPassword: false, recapClientId: 5, recapProjectId: 44, authorRecapUserId: 1, ...o });
    const employee = (email = 'otro@strategee.us') => ({ email, isAdmin: false });
    const admin = { email: 'admin@strategee.us', isAdmin: true };

    it('el autor ve sus actas en cualquier estado, aunque tengan contraseña (sin distinguir mayúsculas)', async () => {
        for (const state of [0, 1, 3, 4]) {
            await expect(build(minute({ state, hasPassword: true })).detail(employee('Autor@Strategee.us'), '10')).resolves.toBeDefined();
        }
    });

    it('un empleado ve una finalizada solo si es miembro del proyecto', async () => {
        await expect(build(minute(), true).detail(employee(), '10')).resolves.toMatchObject({ Contac: { id: '10' } });
        await expect(build(minute(), false).detail(employee(), '10')).rejects.toBeInstanceOf(NotFoundException);
        await expect(build(minute({ recapProjectId: null }), true).detail(employee(), '10')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('un empleado no ve actas ajenas por calificar, aunque sea miembro', async () => {
        await expect(build(minute({ state: 3 }), true).detail(employee(), '10')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('un empleado miembro recibe 403 en una protegida; el administrador la abre', async () => {
        await expect(build(minute({ hasPassword: true }), true).detail(employee(), '10')).rejects.toBeInstanceOf(ForbiddenException);
        await expect(build(minute({ hasPassword: true })).detail(admin, '10')).resolves.toBeDefined();
    });

    it('el administrador ve finalizadas y por calificar de cualquier proyecto, pero no borradores ajenos', async () => {
        await expect(build(minute({ state: 0 })).detail(admin, '10')).resolves.toBeDefined();
        await expect(build(minute({ state: 3 })).detail(admin, '10')).resolves.toBeDefined();
        await expect(build(minute({ state: 1 })).detail(admin, '10')).rejects.toBeInstanceOf(NotFoundException);
        await expect(build(minute({ state: 4 })).detail(admin, '10')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('sin cliente ni proyecto devuelve sus campos en null, como recapmeeting', async () => {
        const detail = await build(minute({ recapClientId: null, recapProjectId: null })).detail(employee('autor@strategee.us'), '10');
        expect(detail.Client).toEqual({ id: null, name: null, img: null });
        expect(detail.Project).toEqual({ id: null, name: null, img: null, client_id: null });
    });

    it('404 si el acta no existe', async () => {
        await expect(build(null).detail(admin, '99')).rejects.toBeInstanceOf(NotFoundException);
    });
});

describe('MinutesStoreService catálogos', () => {
    it('ordena como recapmeeting (collation binaria): mayúsculas primero y, con nombres iguales, por id', async () => {
        const clients = [
            { recapId: 3, name: 'agrogo', logoFile: 'c.png' },
            { recapId: 2, name: 'Zeta', logoFile: 'b.png' },
            { recapId: 9, name: 'AgroGo', logoFile: 'z.png' },
            { recapId: 1, name: 'AgroGo', logoFile: 'a.png' },
        ];
        const store = new MinutesStoreService(
            {} as any, {} as any, {} as any, {} as any, { find: jest.fn(async () => clients) } as any, {} as any, {} as any, {} as any,
        );
        expect((await store.clientsCatalog()).map((c) => `${c.name}#${c.id}`)).toEqual(['AgroGo#1', 'AgroGo#9', 'Zeta#2', 'agrogo#3']);
    });
});
