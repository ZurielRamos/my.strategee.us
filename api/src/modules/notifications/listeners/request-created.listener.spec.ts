import { RequestCreatedListener } from './request-created.listener';
import { NotificationType } from '../enums/notification-type.enum';
import { RequestType } from '@modules/operations/requests/enums/request-type.enum';

const requester = { id: 'worker', firstName: 'Estefanía', lastName: 'Lara', departmentId: 'dept-a' };

const setup = (opts: { requester?: any; managerIds?: string[]; failFor?: string } = {}) => {
    const created: any[] = [];
    const notifications: any = {
        createNotification: jest.fn(async (dto: any) => {
            if (dto.employeeId === opts.failFor) throw new Error('boom');
            created.push(dto);
        }),
    };
    const departments: any = { getManagerIds: jest.fn(async () => opts.managerIds ?? ['boss1', 'boss2']) };
    const employees: any = { findOne: jest.fn(async () => ('requester' in opts ? opts.requester : requester)) };
    return { listener: new RequestCreatedListener(notifications, departments, employees), created, departments, notifications };
};

const event = (over: any = {}) => ({ request: { id: 5, type: RequestType.VACATION, employeeId: 'worker', ...over } as any });

describe('RequestCreatedListener', () => {
    it('avisa a cada encargado del área del solicitante', async () => {
        const { listener, created, departments } = setup();
        await listener.handleRequestCreated(event());
        expect(departments.getManagerIds).toHaveBeenCalledWith('dept-a');
        expect(created.map((c) => c.employeeId).sort()).toEqual(['boss1', 'boss2']);
        expect(created[0]).toMatchObject({
            type: NotificationType.REQUEST_PENDING_REVIEW,
            requestId: 5,
            metadata: { requestType: RequestType.VACATION, requestId: 5, requesterId: 'worker', requesterName: 'Estefanía Lara' },
        });
        expect(created[0].message).toContain('Estefanía Lara');
        expect(created[0].message).toContain('vacaciones');
    });

    it('no avisa por documentos ni por acumulación de compensados', async () => {
        for (const type of [RequestType.DOCUMENT, RequestType.COMPENSATED_TIME_ACCUMULATION]) {
            const { listener, created, departments } = setup();
            await listener.handleRequestCreated(event({ type }));
            expect(created).toEqual([]);
            expect(departments.getManagerIds).not.toHaveBeenCalled();
        }
    });

    it('sí avisa por la acumulación de días Energyze y por beneficios', async () => {
        for (const type of [RequestType.ENERGYZE_DAY_ACCUMULATION, RequestType.BENEFIT, RequestType.COMPENSATED_TIME_USAGE]) {
            const { listener, created } = setup();
            await listener.handleRequestCreated(event({ type }));
            expect(created).toHaveLength(2);
        }
    });

    it('si quien pide es encargado del área, no se avisa a sí mismo', async () => {
        const { listener, created } = setup({ managerIds: ['worker', 'boss2'] });
        await listener.handleRequestCreated(event());
        expect(created.map((c) => c.employeeId)).toEqual(['boss2']);
    });

    it('no avisa si el empleado no tiene área o el área no tiene encargados', async () => {
        const noDept = setup({ requester: { ...requester, departmentId: null } });
        await noDept.listener.handleRequestCreated(event());
        expect(noDept.created).toEqual([]);
        expect(noDept.departments.getManagerIds).not.toHaveBeenCalled();

        const noManagers = setup({ managerIds: [] });
        await noManagers.listener.handleRequestCreated(event());
        expect(noManagers.created).toEqual([]);

        const noEmployee = setup({ requester: null });
        await expect(noEmployee.listener.handleRequestCreated(event())).resolves.toBeUndefined();
    });

    it('si falla el aviso a un encargado, los demás igual lo reciben y no se propaga el error', async () => {
        const { listener, created } = setup({ failFor: 'boss1' });
        await expect(listener.handleRequestCreated(event())).resolves.toBeUndefined();
        expect(created.map((c) => c.employeeId)).toEqual(['boss2']);
    });
});
