import { ForbiddenException } from '@nestjs/common';
import { RequestsService, RequestReviewer } from './requests.service';
import { RequestStatus } from './enums/request-status.enum';
import { RequestType } from './enums/request-type.enum';

const DEPT_A = 'dept-a';
const DEPT_B = 'dept-b';

/** Solicitud de `employeeId`, que pertenece al área `departmentId`. */
const makeRequest = (over: any = {}) => ({
    id: 1, type: RequestType.VACATION, status: RequestStatus.PENDING, details: {}, reviewerComment: '',
    employeeId: 'worker', employee: { id: 'worker', departmentId: DEPT_A }, ...over,
});

/** `requesterIsManager`: quien pide también es encargado de su propia área */
const setup = (request: any, managedDepartments: string[], requesterIsManager = false) => {
    const repo: any = {
        findOne: jest.fn(async () => request),
        save: jest.fn(async (r: any) => r),
    };
    const strategy = { onApprove: jest.fn(), onReject: jest.fn() };
    const departments: any = {
        getManagedDepartmentIds: jest.fn(async () => managedDepartments),
        isManagerOf: jest.fn(async (emp: string, dept: string) =>
            emp === request.employeeId ? requesterIsManager : managedDepartments.includes(dept)),
    };
    const events: any = { emit: jest.fn() };
    const employees: any = {
        findOne: jest.fn(async ({ where }: any) =>
            where.id === 'boss' ? { id: 'boss', firstName: 'Ana', lastName: 'Jefa' } : null),
    };
    const service = new RequestsService(repo, { getStrategy: () => strategy } as any, events, departments, employees);
    return { service, repo, strategy, events, departments, employees };
};

const manager = (employeeId = 'boss'): RequestReviewer => ({ userId: `user-${employeeId}`, employeeId, email: `${employeeId}@t.co`, isAdmin: false });
const admin: RequestReviewer = { userId: 'user-adm', employeeId: 'adm', email: 'adm@t.co', isAdmin: true };

describe('RequestsService: encargados de área', () => {
    it('un encargado aprueba la solicitud de un empleado de su área', async () => {
        const { service, strategy } = setup(makeRequest(), [DEPT_A]);
        const result = await service.approve(1, { reviewerComment: 'ok' }, manager());
        expect(result.status).toBe(RequestStatus.APPROVED);
        expect(strategy.onApprove).toHaveBeenCalled();
    });

    it('un encargado rechaza la solicitud de un empleado de su área', async () => {
        const { service } = setup(makeRequest(), [DEPT_A]);
        const result = await service.reject(1, { reviewerComment: 'no' }, manager());
        expect(result.status).toBe(RequestStatus.REJECTED);
    });

    it('no devuelve ni guarda los datos del empleado', async () => {
        const { service, repo } = setup(makeRequest(), [DEPT_A]);
        const result: any = await service.approve(1, {}, manager());
        expect(result.employee).toBeUndefined();
        expect(repo.save.mock.calls[0][0].employee).toBeUndefined();
    });

    it('un encargado de otra área no puede aprobar ni rechazar', async () => {
        const { service, strategy } = setup(makeRequest(), [DEPT_B]);
        await expect(service.approve(1, {}, manager())).rejects.toBeInstanceOf(ForbiddenException);
        await expect(service.reject(1, {}, manager())).rejects.toBeInstanceOf(ForbiddenException);
        expect(strategy.onApprove).not.toHaveBeenCalled();
    });

    it('un empleado que no es encargado de nada no puede aprobar', async () => {
        const { service } = setup(makeRequest(), []);
        await expect(service.approve(1, {}, manager())).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('un encargado no puede aprobar su propia solicitud', async () => {
        const own = makeRequest({ employeeId: 'boss', employee: { id: 'boss', departmentId: DEPT_A } });
        const { service } = setup(own, [DEPT_A]);
        await expect(service.approve(1, {}, manager('boss'))).rejects.toBeInstanceOf(ForbiddenException);
        await expect(service.reject(1, {}, manager('boss'))).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('la solicitud de otro encargado de la misma área solo la gestiona un administrador', async () => {
        const fromManager = makeRequest({ employeeId: 'boss2', employee: { id: 'boss2', departmentId: DEPT_A } });
        const { service, strategy, repo } = setup(fromManager, [DEPT_A], true);
        await expect(service.approve(1, {}, manager())).rejects.toThrow('solo las puede gestionar un administrador');
        await expect(service.reject(1, {}, manager())).rejects.toThrow('solo las puede gestionar un administrador');
        expect(strategy.onApprove).not.toHaveBeenCalled();
        expect(repo.save).not.toHaveBeenCalled();
        const { service: adminService } = setup(makeRequest({ employeeId: 'boss2', employee: { id: 'boss2', departmentId: DEPT_A } }), [], true);
        await expect(adminService.approve(1, {}, admin)).resolves.toMatchObject({ status: RequestStatus.APPROVED });
    });

    it('un encargado no gestiona solicitudes de documento', async () => {
        const doc = makeRequest({ type: RequestType.DOCUMENT });
        const { service } = setup(doc, [DEPT_A]);
        await expect(service.approve(1, {}, manager())).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('un encargado no gestiona la acumulación de compensados: solo los administradores', async () => {
        const accumulation = makeRequest({ type: RequestType.COMPENSATED_TIME_ACCUMULATION });
        const { service } = setup(accumulation, [DEPT_A]);
        await expect(service.approve(1, {}, manager())).rejects.toBeInstanceOf(ForbiddenException);
        await expect(service.reject(1, {}, manager())).rejects.toBeInstanceOf(ForbiddenException);
        const { service: adminService } = setup(makeRequest({ type: RequestType.COMPENSATED_TIME_ACCUMULATION }), []);
        await expect(adminService.approve(1, {}, admin)).resolves.toMatchObject({ status: RequestStatus.APPROVED });
    });

    it('un empleado sin área no queda cubierto por un encargado', async () => {
        const noDept = makeRequest({ employee: { id: 'worker', departmentId: null } });
        const { service } = setup(noDept, [DEPT_A]);
        await expect(service.approve(1, {}, manager())).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('sin identidad de empleado no puede aprobar', async () => {
        const { service } = setup(makeRequest(), [DEPT_A]);
        await expect(service.approve(1, {}, { userId: 'u', employeeId: null, email: 'u@t.co', isAdmin: false })).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('un administrador sigue aprobando cualquier solicitud, incluso de documento o propia', async () => {
        for (const req of [makeRequest(), makeRequest({ type: RequestType.DOCUMENT }), makeRequest({ employeeId: 'adm' })]) {
            const { service, departments } = setup(req, []);
            const result = await service.approve(1, {}, admin);
            expect(result.status).toBe(RequestStatus.APPROVED);
            expect(departments.isManagerOf).not.toHaveBeenCalled();
        }
    });

    it('una solicitud que ya no está pendiente no se puede aprobar', async () => {
        const { service } = setup(makeRequest({ status: RequestStatus.APPROVED }), [DEPT_A]);
        await expect(service.approve(1, {}, manager())).rejects.toThrow('No se puede aprobar');
    });
});

describe('RequestsService: registro de quién revisó', () => {
    it('un encargado queda registrado con su nombre de empleado y la fecha', async () => {
        const { service } = setup(makeRequest(), [DEPT_A]);
        const before = Date.now();
        const result = await service.approve(1, {}, manager());
        expect(result.reviewerUserId).toBe('user-boss');
        expect(result.reviewerName).toBe('Ana Jefa');
        expect(result.reviewedAt!.getTime()).toBeGreaterThanOrEqual(before);
    });

    it('al rechazar también se registra', async () => {
        const { service } = setup(makeRequest(), [DEPT_A]);
        const result = await service.reject(1, { reviewerComment: 'no' }, manager());
        expect(result).toMatchObject({ reviewerUserId: 'user-boss', reviewerName: 'Ana Jefa' });
        expect(result.reviewedAt).toBeInstanceOf(Date);
    });

    it('un administrador sin empleado asociado queda registrado con su correo', async () => {
        const { service } = setup(makeRequest(), []);
        const result = await service.approve(1, {}, { userId: 'user-x', employeeId: null, email: 'admin@strategee.us', isAdmin: true });
        expect(result.reviewerUserId).toBe('user-x');
        expect(result.reviewerName).toBe('admin@strategee.us');
    });

    it('un administrador con empleado asociado queda con el nombre del empleado', async () => {
        const { service } = setup(makeRequest(), []);
        const result = await service.approve(1, {}, { userId: 'user-boss', employeeId: 'boss', email: 'x@t.co', isAdmin: true });
        expect(result.reviewerName).toBe('Ana Jefa');
    });

    it('una solicitud que se intenta aprobar sin permiso no queda registrada', async () => {
        const { service, repo } = setup(makeRequest(), [DEPT_B]);
        await expect(service.approve(1, {}, manager())).rejects.toBeInstanceOf(ForbiddenException);
        expect(repo.save).not.toHaveBeenCalled();
    });
});

describe('RequestsService.create: aviso a encargados', () => {
    it('emite request.created con la solicitud guardada', async () => {
        const repo: any = { create: (d: any) => ({ id: 9, ...d }), save: jest.fn(async (r: any) => r) };
        const strategy = { validate: jest.fn(), processBeforeSave: jest.fn(async (d: any) => d) };
        const events: any = { emit: jest.fn() };
        const service = new RequestsService(repo, { getStrategy: () => strategy } as any, events, {} as any, {} as any);
        const saved = await service.create('worker', { type: RequestType.VACATION, details: {} } as any);
        expect(events.emit).toHaveBeenCalledWith('request.created', { request: saved });
        expect(saved.status).toBe(RequestStatus.PENDING);
    });
});

describe('RequestsService.findAllManaged', () => {
    const qb = () => {
        const calls: Array<[string, any?]> = [];
        const builder: any = {
            leftJoinAndSelect: () => builder,
            where: (c: string, p?: any) => (calls.push([c, p]), builder),
            andWhere: (c: string, p?: any) => (calls.push([c, p]), builder),
            orderBy: () => builder, skip: () => builder, take: () => builder,
            getManyAndCount: async () => [[], 0],
        };
        return { builder, calls };
    };

    it('sin áreas a cargo devuelve una página vacía sin consultar solicitudes', async () => {
        const { service, repo } = setup(makeRequest(), []);
        repo.createQueryBuilder = jest.fn();
        const result = await service.findAllManaged('boss', { page: 1, limit: 10 } as any);
        expect(result.data).toEqual([]);
        expect(result.meta.total).toBe(0);
        expect(repo.createQueryBuilder).not.toHaveBeenCalled();
    });

    it('filtra por las áreas a cargo, excluye las propias, los documentos y la acumulación de compensados', async () => {
        const { service, repo } = setup(makeRequest(), [DEPT_A, DEPT_B]);
        const { builder, calls } = qb();
        repo.createQueryBuilder = () => builder;
        await service.findAllManaged('boss', { page: 1, limit: 10 } as any);
        const find = (needle: string) => calls.find(([c]) => c.includes(needle));
        expect(find('employee.departmentId IN')?.[1]).toEqual({ departmentIds: [DEPT_A, DEPT_B] });
        expect(find('request.employeeId != :self')?.[1]).toEqual({ self: 'boss' });
        expect(find('NOT EXISTS (SELECT 1 FROM department_managers')).toBeDefined();
        expect(find('request.type NOT IN')?.[1]).toEqual({ excludedTypes: [RequestType.DOCUMENT, RequestType.COMPENSATED_TIME_ACCUMULATION] });
    });
});
