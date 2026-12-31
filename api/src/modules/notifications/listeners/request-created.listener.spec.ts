import { RequestCreatedListener } from './request-created.listener';
import { NotificationType } from '../enums/notification-type.enum';
import { RequestType } from '@modules/operations/requests/enums/request-type.enum';
import { Role } from '@modules/iam/authorization/enums/role.enum';

const worker = {
    id: 'worker', firstName: 'Estefanía', lastName: 'Lara', departmentId: 'dept-a',
    corporateEmail: 'estefania@strategee.us', personalEmail: 'estefania@gmail.com',
    department: { id: 'dept-a', name: 'Digital' }, user: { id: 'u-worker', email: 'estefania@strategee.us' },
};
const employees: Record<string, any> = {
    worker,
    boss1: { id: 'boss1', firstName: 'Ana', lastName: 'Jefa', corporateEmail: 'ana@strategee.us', personalEmail: 'ana@gmail.com', departmentId: 'dept-a' },
    boss2: { id: 'boss2', firstName: 'Luis', lastName: 'Jefe', corporateEmail: null, personalEmail: 'luis@gmail.com', departmentId: 'dept-a' },
};
const users = [
    { id: 'u-adm1', email: 'admin@strategee.us', isActive: true, roles: [Role.ADMIN], employee: null },
    { id: 'u-adm2', email: 'victor@strategee.us', isActive: true, roles: [Role.ADMIN], employee: { firstName: 'Victor', lastName: 'Ramos' } },
    { id: 'u-emp', email: 'otro@strategee.us', isActive: true, roles: [Role.EMPLOYEE], employee: null },
];

const setup = (opts: { requester?: any; managerIds?: string[]; users?: any[]; failEmail?: string; failNotificationFor?: string } = {}) => {
    const notifications: any[] = [];
    const emails: any[] = [];
    const notificationsService: any = {
        createNotification: jest.fn(async (dto: any) => {
            if (dto.employeeId === opts.failNotificationFor) throw new Error('boom');
            notifications.push(dto);
        }),
    };
    const departments: any = { getManagerIds: jest.fn(async () => opts.managerIds ?? ['boss1', 'boss2']) };
    const mail: any = {
        sendNewRequestForReview: jest.fn(async (params: any) => {
            if (params.recipient === opts.failEmail) throw new Error('smtp');
            emails.push(params);
        }),
    };
    const employeeRepo: any = {
        findOne: jest.fn(async () => ('requester' in opts ? opts.requester : worker)),
        find: jest.fn(async ({ where }: any) => where.map((w: any) => employees[w.id]).filter(Boolean)),
    };
    // El repositorio real filtra isActive; el mock lo imita
    const userRepo: any = { find: jest.fn(async () => (opts.users ?? users).filter((u) => u.isActive)) };
    const listener = new RequestCreatedListener(notificationsService, departments, mail, employeeRepo, userRepo);
    return { listener, notifications, emails, departments };
};

const event = (over: any = {}) => ({
    request: { id: 5, type: RequestType.VACATION, employeeId: 'worker', details: { startDate: '2027-01-04' }, createdAt: new Date(), ...over } as any,
});
const to = (emails: any[]) => emails.map((e) => e.recipient).sort();

describe('RequestCreatedListener', () => {
    it('avisa en la app a cada encargado del área', async () => {
        const { listener, notifications, departments } = setup();
        await listener.handleRequestCreated(event());
        expect(departments.getManagerIds).toHaveBeenCalledWith('dept-a');
        expect(notifications.map((n) => n.employeeId).sort()).toEqual(['boss1', 'boss2']);
        expect(notifications[0]).toMatchObject({
            type: NotificationType.REQUEST_PENDING_REVIEW,
            requestId: 5,
            metadata: { requestType: RequestType.VACATION, requestId: 5, requesterId: 'worker', requesterName: 'Estefanía Lara' },
        });
        expect(notifications[0].message).toContain('vacaciones');
    });

    it('envía correo a los administradores activos y a los encargados', async () => {
        const { listener, emails } = setup();
        await listener.handleRequestCreated(event());
        expect(to(emails)).toEqual(['admin@strategee.us', 'ana@strategee.us', 'luis@gmail.com', 'victor@strategee.us']);
        const byTo = Object.fromEntries(emails.map((e) => [e.recipient, e]));
        expect(byTo['admin@strategee.us']).toMatchObject({ actionPath: '/admin/requests', recipientName: 'equipo de administración' });
        expect(byTo['victor@strategee.us']).toMatchObject({ actionPath: '/admin/requests', recipientName: 'Victor Ramos' });
        expect(byTo['ana@strategee.us']).toMatchObject({ actionPath: '/employee/manage-requests', recipientName: 'Ana Jefa' });
        expect(byTo['ana@strategee.us']).toMatchObject({
            requesterName: 'Estefanía Lara', requestType: RequestType.VACATION, requestId: 5, areaName: 'Digital',
            details: { startDate: '2027-01-04' },
        });
        expect(byTo['ana@strategee.us'].adminOnlyReason).toBeNull();
    });

    it('no envía correo a usuarios que no son administradores ni a administradores inactivos', async () => {
        const inactive = { id: 'u-x', email: 'inactivo@strategee.us', isActive: false, roles: [Role.ADMIN], employee: null };
        const { listener, emails } = setup({ users: [...users, inactive] });
        await listener.handleRequestCreated(event());
        expect(to(emails)).not.toContain('otro@strategee.us');
        expect(to(emails)).not.toContain('inactivo@strategee.us');
    });

    it('si un administrador también es encargado, recibe un solo correo, con el enlace del panel de administración', async () => {
        const adminManager = { id: 'u-ana', email: 'ana@strategee.us', isActive: true, roles: [Role.ADMIN], employee: { firstName: 'Ana', lastName: 'Jefa' } };
        const { listener, emails } = setup({ users: [adminManager] });
        await listener.handleRequestCreated(event());
        const toAna = emails.filter((e) => e.recipient === 'ana@strategee.us');
        expect(toAna).toHaveLength(1);
        expect(toAna[0].actionPath).toBe('/admin/requests');
    });

    describe('documentos y acumulación de compensados', () => {
        for (const type of [RequestType.DOCUMENT, RequestType.COMPENSATED_TIME_ACCUMULATION]) {
            it(`${type}: solo los administradores reciben correo; los encargados nada`, async () => {
                const { listener, notifications, emails } = setup();
                await listener.handleRequestCreated(event({ type }));
                expect(notifications).toEqual([]);
                expect(to(emails)).toEqual(['admin@strategee.us', 'victor@strategee.us']);
                expect(emails[0].adminOnlyReason).toContain('solo lo gestionan los administradores');
            });
        }
    });

    describe('cuando quien pide es encargado de su área', () => {
        const managerRequester = { ...employees.boss1, department: { id: 'dept-a', name: 'Digital' }, user: { id: 'u-ana', email: 'ana@strategee.us' } };

        it('no avisa a los otros encargados: solo los administradores reciben correo', async () => {
            const { listener, notifications, emails } = setup({ requester: managerRequester });
            await listener.handleRequestCreated(event({ employeeId: 'boss1' }));
            expect(notifications).toEqual([]);
            expect(to(emails)).toEqual(['admin@strategee.us', 'victor@strategee.us']);
            expect(emails[0].adminOnlyReason).toContain('solo la puede aprobar un administrador');
        });

        it('si además es administrador, no se envía correo a sí mismo', async () => {
            const anaAdmin = { id: 'u-ana', email: 'ana@strategee.us', isActive: true, roles: [Role.ADMIN], employee: { firstName: 'Ana', lastName: 'Jefa' } };
            const { listener, emails } = setup({ requester: managerRequester, users: [anaAdmin, users[0]] });
            await listener.handleRequestCreated(event({ employeeId: 'boss1' }));
            expect(to(emails)).toEqual(['admin@strategee.us']);
        });
    });

    it('nadie recibe correo de su propia solicitud, aunque use otro de sus correos', async () => {
        const selfAdmin = { id: 'u-worker', email: 'estefania@strategee.us', isActive: true, roles: [Role.ADMIN], employee: null };
        const { listener, emails } = setup({ users: [selfAdmin, users[0]] });
        await listener.handleRequestCreated(event());
        expect(to(emails)).not.toContain('estefania@strategee.us');
        expect(to(emails)).toContain('admin@strategee.us');
    });

    it('un empleado sin área: solo los administradores reciben correo', async () => {
        const { listener, notifications, emails, departments } = setup({ requester: { ...worker, departmentId: null, department: null } });
        await listener.handleRequestCreated(event());
        expect(departments.getManagerIds).not.toHaveBeenCalled();
        expect(notifications).toEqual([]);
        expect(to(emails)).toEqual(['admin@strategee.us', 'victor@strategee.us']);
        expect(emails[0].areaName).toBeNull();
    });

    it('si el empleado no existe, no hace nada ni falla', async () => {
        const { listener, emails, notifications } = setup({ requester: null });
        await expect(listener.handleRequestCreated(event())).resolves.toBeUndefined();
        expect(emails).toEqual([]);
        expect(notifications).toEqual([]);
    });

    it('si falla un correo o un aviso, los demás igual se envían y no se propaga el error', async () => {
        const { listener, emails, notifications } = setup({ failEmail: 'admin@strategee.us', failNotificationFor: 'boss1' });
        await expect(listener.handleRequestCreated(event())).resolves.toBeUndefined();
        expect(to(emails)).toEqual(['ana@strategee.us', 'luis@gmail.com', 'victor@strategee.us']);
        expect(notifications.map((n) => n.employeeId)).toEqual(['boss2']);
    });
});
