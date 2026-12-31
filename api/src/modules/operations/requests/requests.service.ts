import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Request } from './entities/request.entity';
import { Employee } from '@modules/core/employees/entities/employee.entity';
import { RequestStrategyFactory } from './factories/request-strategy.factory';
import { RequestStatus } from './enums/request-status.enum';
import { CreateRequestDto } from './dto/create-request.dto';
import { FilterRequestsDto } from './dto/filter-request.dto';
import { PaginatedResult } from '@common/interfaces/pagination.interface';
import { ProcessRequestDto } from './dto/processs-request.dto';
import { MANAGER_EXCLUDED_TYPES } from './manager-scope';
import { DepartmentsService } from '@modules/organization/departments/departments.service';

/** Quién revisa la solicitud. Un administrador puede con cualquiera; un encargado, solo con las de su área. */
export interface RequestReviewer {
    /** ID del usuario (cuenta) que revisa */
    userId: string | null;
    /** ID de su empleado asociado; los administradores pueden no tener uno */
    employeeId: string | null;
    email: string | null;
    isAdmin: boolean;
}

export { MANAGER_EXCLUDED_TYPES };

@Injectable()
export class RequestsService {
    constructor(
        @InjectRepository(Request)
        private requestRepository: Repository<Request>,
        private strategyFactory: RequestStrategyFactory,
        private eventEmitter: EventEmitter2,
        private departmentsService: DepartmentsService,
        @InjectRepository(Employee)
        private employeesRepository: Repository<Employee>,
    ) { }

    async create(employeeId: string, createDto: CreateRequestDto): Promise<Request> {
        // 1. Obtener la estrategia correcta según el 'type'
        const strategy = this.strategyFactory.getStrategy(createDto.type);

        // 2. Delegar la validación de los detalles a la estrategia
        await strategy.validate(createDto.details, employeeId);

        // 3. Procesar datos antes de guardar (si la estrategia lo requiere)
        const processedDetails = await strategy.processBeforeSave(createDto.details, employeeId);

        // 4. Crear y Guardar la solicitud
        const newRequest = this.requestRepository.create({
            employeeId,
            type: createDto.type,
            details: processedDetails,
            status: RequestStatus.PENDING,
        });

        const saved = await this.requestRepository.save(newRequest);
        // Avisa a los encargados del área del empleado (lo atiende el módulo de notificaciones)
        this.eventEmitter.emit('request.created', { request: saved });
        return saved;
    }

    async findAllByEmployee(employeeId: string, queryDto?: FilterRequestsDto): Promise<PaginatedResult<Request>> {
        console.log('findAllByEmployee called with:', { employeeId, queryDto });
        const { page = 1, limit = 20, sortBy = 'createdAt', order = 'DESC' } = queryDto || {};
        const offset = (page - 1) * limit;

        // 1. Iniciar QueryBuilder
        const queryBuilder = this.requestRepository.createQueryBuilder('request');

        // 2. Filtrar por empleado
        queryBuilder.where('request.employeeId = :employeeId', { employeeId });

        // 3. Aplicar Filtros Dinámicos
        if (queryDto?.type) {
            queryBuilder.andWhere('request.type = :type', { type: queryDto.type });
        }

        if (queryDto?.status) {
            queryBuilder.andWhere('request.status = :status', { status: queryDto.status });
        }

        // Filtro de Rango de Fechas (createdAt)
        if (queryDto?.dateFrom) {
            queryBuilder.andWhere('request.createdAt >= :dateFrom', {
                dateFrom: `${queryDto.dateFrom} 00:00:00`
            });
        }

        if (queryDto?.dateTo) {
            queryBuilder.andWhere('request.createdAt <= :dateTo', {
                dateTo: `${queryDto.dateTo} 23:59:59`
            });
        }

        // 4. Ordenación y Paginación
        const safeSortBy = ['createdAt', 'id', 'status', 'type'].includes(sortBy) ? `request.${sortBy}` : 'request.createdAt';

        queryBuilder
            .orderBy(safeSortBy, order === 'DESC' ? 'DESC' : 'ASC')
            .skip(offset)
            .take(limit);

        // 5. Ejecutar
        const [items, totalItems] = await queryBuilder.getManyAndCount();

        // 6. Mapear Respuesta
        const totalPages = Math.ceil(totalItems / limit);

        const result = {
            data: items,
            meta: {
                page,
                limit,
                total: totalItems,
                totalPages,
            },
        };

        console.log('findAllByEmployee result:', { 
            dataLength: items.length, 
            total: totalItems, 
            totalPages,
            page,
            limit 
        });

        return result;
    }


    /**
     * Solicitudes de los empleados de las áreas que el empleado gestiona (sin las suyas ni los tipos que
     * un encargado no gestiona). Si no es encargado de ningún área, devuelve una página vacía.
     */
    async findAllManaged(managerEmployeeId: string | null, queryDto: FilterRequestsDto): Promise<PaginatedResult<Request>> {
        const departmentIds = await this.departmentsService.getManagedDepartmentIds(managerEmployeeId);
        if (!managerEmployeeId || departmentIds.length === 0) {
            const { page = 1, limit = 10 } = queryDto;
            return { data: [], meta: { page, limit, total: 0, totalPages: 0 } };
        }
        return this.findAll(queryDto, { departmentIds, excludeEmployeeId: managerEmployeeId });
    }

    async findAll(
        queryDto: FilterRequestsDto,
        scope?: { departmentIds: string[]; excludeEmployeeId: string },
    ): Promise<PaginatedResult<Request>> {
        const { page = 1, limit = 10, sortBy = 'createdAt', order = 'DESC' } = queryDto;
        const offset = (page - 1) * limit;

        // 1. Iniciar QueryBuilder
        const queryBuilder = this.requestRepository.createQueryBuilder('request');

        // 2. Unir con Empleado (Necesitamos saber quién hizo la solicitud)
        // Seleccionamos solo campos clave para no exponer info sensible innecesaria
        queryBuilder.leftJoinAndSelect('request.employee', 'employee');

        // Alcance de un encargado: solo empleados de sus áreas, sin sus propias solicitudes
        if (scope) {
            queryBuilder
                .andWhere('employee.departmentId IN (:...departmentIds)', { departmentIds: scope.departmentIds })
                .andWhere('request.employeeId != :self', { self: scope.excludeEmployeeId })
                .andWhere('request.type NOT IN (:...excludedTypes)', { excludedTypes: MANAGER_EXCLUDED_TYPES })
                // Las solicitudes de un encargado de su propia área solo las aprueba un administrador
                .andWhere(
                    'NOT EXISTS (SELECT 1 FROM department_managers dm WHERE dm.employee_id = request.employee_id AND dm.department_id = employee.department_id)',
                );
        }

        // 3. Aplicar Filtros Dinámicos

        if (queryDto.type) {
            queryBuilder.andWhere('request.type = :type', { type: queryDto.type });
        }

        if (queryDto.status) {
            queryBuilder.andWhere('request.status = :status', { status: queryDto.status });
        }

        if (queryDto.employeeId) {
            queryBuilder.andWhere('request.employeeId = :employeeId', { employeeId: queryDto.employeeId });
        }

        // Filtro de Rango de Fechas (createdAt)
        if (queryDto.dateFrom) {
            queryBuilder.andWhere('request.createdAt >= :dateFrom', {
                dateFrom: `${queryDto.dateFrom} 00:00:00` // Inicio del día
            });
        }

        if (queryDto.dateTo) {
            queryBuilder.andWhere('request.createdAt <= :dateTo', {
                dateTo: `${queryDto.dateTo} 23:59:59` // Fin del día
            });
        }

        // Search support - commenting out since  not in DTO
        // if (queryDto.search) {
        //     queryBuilder.andWhere(
        //         '(request.id LIKE :search OR request.reviewerComment LIKE :search)',
        //         { search: `%${queryDto.search}%` }
        //     );
        // }

        // 4. Ordenación y Paginación
        // Aseguramos que el sort sea seguro (solo campos de request)
        const safeSortBy = ['createdAt', 'id', 'status', 'type'].includes(sortBy) ? `request.${sortBy}` : 'request.createdAt';

        queryBuilder
            .orderBy(safeSortBy, order === 'DESC' ? 'DESC' : 'ASC')
            .skip(offset)
            .take(limit);

        // 5. Ejecutar
        const [items, totalItems] = await queryBuilder.getManyAndCount();

        // 6. Mapear Respuesta
        const totalPages = Math.ceil(totalItems / limit);

        return {
            data: items,
            meta: {
                page,
                limit,
                total: totalItems,
                totalPages,
            },
        };
    }




    // ---------------------------------------------------------
    // 1. APROBAR (Solo Admin)
    // ---------------------------------------------------------
    async approve(id: number, processDto: ProcessRequestDto, reviewer?: RequestReviewer): Promise<Request> {
        const request = await this.requestRepository.findOne({ where: { id }, relations: { employee: true } });
        if (!request) throw new NotFoundException('Solicitud no encontrada');
        await this.assertCanReview(request, reviewer);
        // El empleado se cargó solo para validar el área: no se guarda ni se devuelve a quien revisa
        delete (request as { employee?: unknown }).employee;

        if (request.status !== RequestStatus.PENDING) {
            throw new BadRequestException(`No se puede aprobar una solicitud en estado ${request.status}`);
        }

        // Guardar el estado anterior
        const previousStatus = request.status;

        // 1. Actualizar estado
        request.status = RequestStatus.APPROVED;
        await this.stampReviewer(request, reviewer);
        request.reviewerComment = processDto.reviewerComment || '';
        const savedRequest = await this.requestRepository.save(request);

        // 2. Emitir evento de cambio de estado
        this.eventEmitter.emit('request.status.changed', {
            request: savedRequest,
            previousStatus,
            newStatus: savedRequest.status,
        });

        // 3. Ejecutar lógica específica de la estrategia (Side Effects)
        const strategy = this.strategyFactory.getStrategy(request.type);
        await strategy.onApprove(savedRequest);

        return savedRequest;
    }

    // ---------------------------------------------------------
    // 2. RECHAZAR (Solo Admin)
    // ---------------------------------------------------------
    async reject(id: number, processDto: ProcessRequestDto, reviewer?: RequestReviewer): Promise<Request> {
        const request = await this.requestRepository.findOne({ where: { id }, relations: { employee: true } });
        if (!request) throw new NotFoundException('Solicitud no encontrada');
        await this.assertCanReview(request, reviewer);
        // El empleado se cargó solo para validar el área: no se guarda ni se devuelve a quien revisa
        delete (request as { employee?: unknown }).employee;

        if (request.status !== RequestStatus.PENDING) {
            throw new BadRequestException(`No se puede rechazar una solicitud en estado ${request.status}`);
        }

        // Guardar el estado anterior
        const previousStatus = request.status;

        // 1. Actualizar estado
        request.status = RequestStatus.REJECTED;
        await this.stampReviewer(request, reviewer);
        request.reviewerComment = processDto.reviewerComment || ''; // Motivo del rechazo
        const savedRequest = await this.requestRepository.save(request);

        // 2. Emitir evento de cambio de estado
        this.eventEmitter.emit('request.status.changed', {
            request: savedRequest,
            previousStatus,
            newStatus: savedRequest.status,
        });

        // 3. Ejecutar lógica específica
        const strategy = this.strategyFactory.getStrategy(request.type);
        await strategy.onReject(savedRequest);

        return savedRequest;
    }

    /** Registra quién revisó la solicitud y cuándo. */
    private async stampReviewer(request: Request, reviewer?: RequestReviewer): Promise<void> {
        request.reviewerUserId = reviewer?.userId ?? null;
        request.reviewerName = await this.reviewerDisplayName(reviewer);
        request.reviewedAt = new Date();
    }

    /** Nombre del empleado asociado; si no tiene, el correo de la cuenta. */
    private async reviewerDisplayName(reviewer?: RequestReviewer): Promise<string | null> {
        if (!reviewer) return null;
        if (reviewer.employeeId) {
            const employee = await this.employeesRepository.findOne({
                where: { id: reviewer.employeeId },
                select: { id: true, firstName: true, lastName: true },
            });
            if (employee) return `${employee.firstName} ${employee.lastName}`.trim();
        }
        return reviewer.email;
    }

    /**
     * Un administrador revisa cualquier solicitud. Cualquier otro solo puede revisar la de un empleado
     * de un área de la que es encargado, nunca la suya, nunca la de otro encargado de esa área y nunca
     * de un tipo que los encargados no gestionan.
     * Sin `reviewer` (llamadas internas) no se restringe.
     */
    private async assertCanReview(request: Request, reviewer?: RequestReviewer): Promise<void> {
        if (!reviewer || reviewer.isAdmin) return;
        const denied = new ForbiddenException('No tienes permiso para gestionar esta solicitud.');
        if (!reviewer.employeeId || request.employeeId === reviewer.employeeId) throw denied;
        if (MANAGER_EXCLUDED_TYPES.includes(request.type)) throw denied;
        const departmentId = request.employee?.departmentId;
        const isManager = await this.departmentsService.isManagerOf(reviewer.employeeId, departmentId);
        if (!isManager) throw denied;
        // Si quien pide también es encargado de su área, solo un administrador la puede aprobar o rechazar
        if (await this.departmentsService.isManagerOf(request.employeeId, departmentId)) {
            throw new ForbiddenException('Las solicitudes de los encargados de área solo las puede gestionar un administrador.');
        }
    }

    // ---------------------------------------------------------
    // 3. CANCELAR (Solo Empleado - Dueño)
    // ---------------------------------------------------------
    async cancel(id: number, employeeId: string): Promise<Request> {
        const request = await this.requestRepository.findOneBy({ id });
        if (!request) throw new NotFoundException('Solicitud no encontrada');

        // Validar propiedad
        if (request.employeeId !== employeeId) {
            throw new ForbiddenException('No tienes permiso para cancelar esta solicitud.');
        }

        // Solo se puede cancelar si está pendiente
        if (request.status !== RequestStatus.PENDING) {
            throw new BadRequestException('Solo se pueden cancelar solicitudes pendientes. Contacte a RRHH.');
        }

        // Guardar el estado anterior
        const previousStatus = request.status;

        request.status = RequestStatus.CANCELLED;
        const savedRequest = await this.requestRepository.save(request);

        // Emitir evento de cambio de estado
        this.eventEmitter.emit('request.status.changed', {
            request: savedRequest,
            previousStatus,
            newStatus: savedRequest.status,
        });

        return savedRequest;
    }

    // ---------------------------------------------------------
    // 4. ACTUALIZAR (Solo Empleado - Dueño - Solo Pendientes)
    // ---------------------------------------------------------
    async update(id: number, employeeId: string, updateData: { details?: any }): Promise<Request> {
        const request = await this.requestRepository.findOneBy({ id });
        if (!request) throw new NotFoundException('Solicitud no encontrada');

        // Validar propiedad
        if (request.employeeId !== employeeId) {
            throw new ForbiddenException('No tienes permiso para actualizar esta solicitud.');
        }

        // Solo se puede actualizar si está pendiente
        if (request.status !== RequestStatus.PENDING) {
            throw new BadRequestException('Solo se pueden actualizar solicitudes pendientes.');
        }

        // Actualizar detalles si se proporcionan
        if (updateData.details) {
            request.details = {
                ...request.details,
                ...updateData.details
            };
        }

        return this.requestRepository.save(request);
    }

    // ... otros métodos (approve, reject)
}