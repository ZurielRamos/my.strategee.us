import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Employee } from '@modules/core/employees/entities/employee.entity';
import { User } from '@modules/iam/users/entities/user.entity';
import { Role } from '@modules/iam/authorization/enums/role.enum';
import { MailService } from '@modules/infrastructure/mail/mail.service';
import { DepartmentsService } from '@modules/organization/departments/departments.service';
import { MANAGER_EXCLUDED_TYPES } from '@modules/operations/requests/manager-scope';
import { NotificationsService } from '../notifications.service';
import { NotificationType } from '../enums/notification-type.enum';
import { RequestCreatedEvent } from '../interfaces/request-created-event.interface';
import { REQUEST_TYPE_LABELS } from '../notification-template-keys';

const ADMIN_REVIEW_PATH = '/admin/requests';
const MANAGER_REVIEW_PATH = '/employee/manage-requests';

interface EmailRecipient {
    email: string;
    name: string;
    actionPath: string;
    adminOnlyReason?: string | null;
}

/**
 * Cuando un empleado registra una solicitud:
 * - A los encargados de su área que la pueden gestionar: notificación en la app (push y WhatsApp según lo
 *   configurado) y un correo.
 * - A todos los administradores activos: un correo, sea cual sea el tipo de solicitud.
 *
 * Los encargados no reciben nada si la solicitud es de un tipo que no gestionan (documentos, acumulación de
 * compensados) o si quien pide es encargado de su propia área: esas solo las aprueba un administrador.
 * Nadie recibe aviso de su propia solicitud.
 */
@Injectable()
export class RequestCreatedListener {
    private readonly logger = new Logger(RequestCreatedListener.name);

    constructor(
        private readonly notificationsService: NotificationsService,
        private readonly departmentsService: DepartmentsService,
        private readonly mailService: MailService,
        @InjectRepository(Employee)
        private readonly employeeRepository: Repository<Employee>,
        @InjectRepository(User)
        private readonly userRepository: Repository<User>,
    ) {}

    @OnEvent('request.created')
    async handleRequestCreated({ request }: RequestCreatedEvent): Promise<void> {
        try {
            const requester = await this.employeeRepository.findOne({
                where: { id: request.employeeId },
                relations: { department: true, user: true },
            });
            if (!requester) return;

            const requesterName = `${requester.firstName} ${requester.lastName}`.trim();
            const requestLabel = REQUEST_TYPE_LABELS[request.type] ?? 'solicitud';

            const managerIds = requester.departmentId
                ? await this.departmentsService.getManagerIds(requester.departmentId)
                : [];
            const requesterIsManager = managerIds.includes(requester.id);
            const excludedType = MANAGER_EXCLUDED_TYPES.includes(request.type);
            const managersHandleIt = !excludedType && !requesterIsManager;
            const managerRecipientIds = managersHandleIt ? managerIds.filter((id) => id !== requester.id) : [];

            const adminOnlyReason = requesterIsManager
                ? `${requesterName} es encargado(a) de su área: esta solicitud solo la puede aprobar un administrador.`
                : excludedType
                    ? 'Este tipo de solicitud solo lo gestionan los administradores.'
                    : null;

            await Promise.allSettled([
                this.notifyManagersInApp(managerRecipientIds, request, requester.id, requesterName, requestLabel),
                this.emailReviewers(request, requester, requesterName, managerRecipientIds, adminOnlyReason),
            ]);
        } catch (error) {
            this.logger.error(`Error al avisar de la solicitud ${request?.id}: ${error.message}`, error.stack);
        }
    }

    /** Notificación en la app (sale también por push y WhatsApp). El correo se envía aparte, en emailReviewers. */
    private async notifyManagersInApp(
        managerIds: string[],
        request: RequestCreatedEvent['request'],
        requesterId: string,
        requesterName: string,
        requestLabel: string,
    ): Promise<void> {
        const message = `${requesterName} registró una solicitud de ${requestLabel}. Revísala en Gestionar Solicitudes.`;
        await Promise.allSettled(
            managerIds.map((managerId) =>
                this.notificationsService
                    .createNotification({
                        type: NotificationType.REQUEST_PENDING_REVIEW,
                        message,
                        metadata: { requestType: request.type, requestId: request.id, requesterId, requesterName },
                        employeeId: managerId,
                        requestId: request.id,
                    })
                    .catch((error) => this.logger.error(`No se pudo avisar al encargado ${managerId}: ${error.message}`)),
            ),
        );
    }

    /** Correo a los administradores activos y a los encargados que gestionan la solicitud, sin repetir direcciones. */
    private async emailReviewers(
        request: RequestCreatedEvent['request'],
        requester: Employee,
        requesterName: string,
        managerIds: string[],
        adminOnlyReason: string | null,
    ): Promise<void> {
        const ownEmails = new Set(
            [requester.corporateEmail, requester.personalEmail, requester.user?.email]
                .filter((e): e is string => !!e)
                .map((e) => e.trim().toLowerCase()),
        );
        const recipients = new Map<string, EmailRecipient>();
        const add = (email: string | null | undefined, recipient: Omit<EmailRecipient, 'email'>) => {
            const key = email?.trim().toLowerCase();
            if (!key || ownEmails.has(key) || recipients.has(key)) return;
            recipients.set(key, { email: email!.trim(), ...recipient });
        };

        // Administradores primero: si alguien es administrador y encargado, recibe el enlace del panel de administración
        const users = await this.userRepository.find({ where: { isActive: true }, relations: { employee: true } });
        for (const user of users) {
            if (!user.roles?.includes(Role.ADMIN) || user.id === requester.user?.id) continue;
            const name = user.employee ? `${user.employee.firstName} ${user.employee.lastName}`.trim() : 'equipo de administración';
            add(user.email, { name, actionPath: ADMIN_REVIEW_PATH, adminOnlyReason });
        }

        if (managerIds.length) {
            const managers = await this.employeeRepository.find({ where: managerIds.map((id) => ({ id })) });
            for (const manager of managers) {
                add(manager.corporateEmail || manager.personalEmail, {
                    name: `${manager.firstName} ${manager.lastName}`.trim(),
                    actionPath: MANAGER_REVIEW_PATH,
                });
            }
        }

        // Un fallo con una dirección no impide enviar a las demás
        await Promise.allSettled(
            [...recipients.values()].map((recipient) =>
                this.mailService
                    .sendNewRequestForReview({
                        recipient: recipient.email,
                        recipientName: recipient.name,
                        requesterName,
                        requestType: request.type,
                        requestId: request.id,
                        areaName: requester.department?.name ?? null,
                        createdAt: request.createdAt,
                        details: request.details,
                        actionPath: recipient.actionPath,
                        adminOnlyReason: recipient.adminOnlyReason ?? null,
                    })
                    .catch((error) =>
                        this.logger.error(`No se pudo enviar el aviso de la solicitud ${request.id} a ${recipient.email}: ${error.message}`),
                    ),
            ),
        );
    }
}
