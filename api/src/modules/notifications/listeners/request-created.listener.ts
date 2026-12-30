import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Employee } from '@modules/core/employees/entities/employee.entity';
import { DepartmentsService } from '@modules/organization/departments/departments.service';
import { MANAGER_EXCLUDED_TYPES } from '@modules/operations/requests/manager-scope';
import { NotificationsService } from '../notifications.service';
import { NotificationType } from '../enums/notification-type.enum';
import { RequestCreatedEvent } from '../interfaces/request-created-event.interface';
import { REQUEST_TYPE_LABELS } from '../notification-template-keys';

/**
 * Avisa a los encargados del área de un empleado cuando este registra una solicitud que pueden revisar.
 * Cada aviso es una notificación normal: sale por push, correo y WhatsApp según lo configurado.
 */
@Injectable()
export class RequestCreatedListener {
    private readonly logger = new Logger(RequestCreatedListener.name);

    constructor(
        private readonly notificationsService: NotificationsService,
        private readonly departmentsService: DepartmentsService,
        @InjectRepository(Employee)
        private readonly employeeRepository: Repository<Employee>,
    ) {}

    @OnEvent('request.created')
    async handleRequestCreated({ request }: RequestCreatedEvent): Promise<void> {
        try {
            // Los encargados no gestionan estos tipos (los atiende un administrador)
            if (MANAGER_EXCLUDED_TYPES.includes(request.type)) return;

            const requester = await this.employeeRepository.findOne({
                where: { id: request.employeeId },
                select: { id: true, firstName: true, lastName: true, departmentId: true },
            });
            if (!requester?.departmentId) return;

            const managerIds = await this.departmentsService.getManagerIds(requester.departmentId);
            // Si quien pide es encargado del área, no se avisa a sí mismo
            const recipients = managerIds.filter((id) => id !== requester.id);
            if (recipients.length === 0) return;

            const requesterName = `${requester.firstName} ${requester.lastName}`.trim();
            const requestLabel = REQUEST_TYPE_LABELS[request.type] ?? 'solicitud';
            const message = `${requesterName} registró una solicitud de ${requestLabel}. Revísala en Gestionar Solicitudes.`;

            // Un fallo con un encargado no impide avisar a los demás
            await Promise.allSettled(
                recipients.map((managerId) =>
                    this.notificationsService
                        .createNotification({
                            type: NotificationType.REQUEST_PENDING_REVIEW,
                            message,
                            metadata: {
                                requestType: request.type,
                                requestId: request.id,
                                requesterId: requester.id,
                                requesterName,
                            },
                            employeeId: managerId,
                            requestId: request.id,
                        })
                        .catch((error) =>
                            this.logger.error(`No se pudo avisar al encargado ${managerId}: ${error.message}`),
                        ),
                ),
            );
        } catch (error) {
            this.logger.error(`Error al avisar a los encargados de la solicitud ${request?.id}: ${error.message}`, error.stack);
        }
    }
}
