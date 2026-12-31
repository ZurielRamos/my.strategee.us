import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PushNotificationService } from '../push-notification.service';
import { PushNotificationPayload } from '../interfaces';
import { Notification } from '../entities/notification.entity';
import { NotificationType } from '../enums/notification-type.enum';
import { Employee } from '@modules/core/employees/entities/employee.entity';
import { EmployeeSettings } from '@modules/core/employees/entities/employee-settings.entity';
import { SmarterService } from '@modules/infrastructure/smarter/smarter.service';
import { REQUEST_TYPE_LABELS } from '../notification-template-keys';
import { MailService } from '@modules/infrastructure/mail/mail.service';

export interface NotificationCreatedEvent {
    notificationId: number;
}

/** Ruta de la app (relativa a /employee/) a la que lleva el botón de cada tipo de notificación. */
const NOTIFICATION_ROUTES: Record<string, string> = {
    [NotificationType.REQUEST_STATUS_CHANGE]: 'requests',
    [NotificationType.REQUEST_PENDING_REVIEW]: 'manage-requests',
};

@Injectable()
export class NotificationCreatedListener {
    private readonly logger = new Logger(NotificationCreatedListener.name);

    constructor(
        private pushNotificationService: PushNotificationService,
        private mailService: MailService,
        private smarterService: SmarterService,
        @InjectRepository(Notification)
        private notificationRepository: Repository<Notification>,
        @InjectRepository(Employee)
        private employeeRepository: Repository<Employee>,
        @InjectRepository(EmployeeSettings)
        private employeeSettingsRepository: Repository<EmployeeSettings>,
    ) {}

    @OnEvent('notification.created')
    async handleNotificationCreated(event: NotificationCreatedEvent): Promise<void> {
        try {
            const { notificationId } = event;

            const notification = await this.notificationRepository.findOne({
                where: { id: notificationId },
                relations: ['request'],
            });

            if (!notification) {
                this.logger.warn(`Notification ${notificationId} not found`);
                return;
            }

            // Push notification
            const payload: PushNotificationPayload = {
                notification: {
                    title: this.getNotificationTitle(notification),
                    body: notification.message,
                },
                data: {
                    notificationId: notification.id.toString(),
                    requestId: notification.requestId?.toString() || '',
                    type: notification.type,
                },
            };

            await this.pushNotificationService.sendToEmployee(notification.employeeId, payload);

            // Email notifications
            await this.sendEmailIfEnabled(notification);
            // WhatsApp (Smarter)
            await this.sendWhatsappIfConfigured(notification);

        } catch (error) {
            this.logger.error(
                `Error handling notification.created event: ${error.message}`,
                error.stack,
            );
        }
    }

    private async sendEmailIfEnabled(notification: Notification): Promise<void> {
        // El aviso a encargados ya se envía por correo con su propia plantilla (RequestCreatedListener)
        if (notification.type === NotificationType.REQUEST_PENDING_REVIEW) return;
        const [employee, settings] = await Promise.all([
            this.employeeRepository.findOne({ where: { id: notification.employeeId } }),
            this.employeeSettingsRepository.findOne({ where: { employeeId: notification.employeeId } }),
        ]);

        if (!employee || !settings) return;

        const title = this.getNotificationTitle(notification);
        const fullName = `${employee.firstName} ${employee.lastName}`;
        const emails: string[] = [];

        if (settings.personalEmailNotification && employee.personalEmail) {
            emails.push(employee.personalEmail);
        }

        if (settings.corporativeEmailNotification && employee.corporateEmail) {
            emails.push(employee.corporateEmail);
        }

        await Promise.all(
            emails.map(email =>
                this.mailService
                    .sendNotification(email, fullName, title, notification.message, notification.metadata)
                    .catch(err =>
                        this.logger.error(`Error sending notification email to ${email}: ${err.message}`)
                    )
            )
        );
    }

    /**
     * Envía la notificación por WhatsApp con la plantilla configurada para su tipo.
     * Smarter crea el contacto si el teléfono aún no existe. Un fallo aquí no afecta push ni correo.
     */
    private async sendWhatsappIfConfigured(notification: Notification): Promise<void> {
        try {
            const config = await this.smarterService.getConfig();
            if (!config?.enabled) return;
            // Plantilla de la variante (p. ej. REQUEST_STATUS_CHANGE:APPROVED) o, si no hay, la del tipo
            const variant = notification.metadata?.newStatus as string | undefined;
            const mapping =
                (variant && (await this.smarterService.findTemplateMapping(`${notification.type}:${variant}`))) ||
                (await this.smarterService.findTemplateMapping(notification.type));
            if (!mapping?.enabled) return;
            const employee = await this.employeeRepository.findOne({ where: { id: notification.employeeId } });
            if (!employee?.personalPhone) return;
            const sources: Record<string, string> = {
                employeeFirstName: employee.firstName,
                employeeFullName: `${employee.firstName} ${employee.lastName}`,
                title: this.getNotificationTitle(notification),
                message: notification.message,
                requestType: REQUEST_TYPE_LABELS[notification.metadata?.requestType as keyof typeof REQUEST_TYPE_LABELS] ?? 'solicitud',
                requesterName: (notification.metadata?.requesterName as string) || 'Un compañero',
                // WhatsApp rechaza variables vacías
                reviewerComment: (notification.metadata?.reviewerComment as string)?.trim() || 'Sin comentarios',
            };
            const buttonValues: Record<string, string> = {
                route: NOTIFICATION_ROUTES[notification.type] ?? '',
                requestId: notification.requestId?.toString() ?? '',
                notificationId: notification.id.toString(),
            };
            await this.smarterService.sendTemplate({
                phone: employee.personalPhone,
                name: sources.employeeFullName,
                templateName: mapping.templateName,
                languageCode: mapping.languageCode,
                buttons: (mapping.buttons ?? []).map(key => buttonValues[key] ?? ''),
                // Meta no admite saltos de línea ni más de 4 espacios seguidos en una variable
                variables: (mapping.variables ?? []).map(key =>
                    (sources[key] ?? '').replace(/\s*[\r\n\t]+\s*/g, ' ').replace(/ {5,}/g, '    ').trim(),
                ),
            });
        } catch (error) {
            this.logger.error(`Error sending WhatsApp notification ${notification.id}: ${error.message}`);
        }
    }

    private getNotificationTitle(notification: Notification): string {
        switch (notification.type) {
            case NotificationType.REQUEST_STATUS_CHANGE:
                return 'Actualización de Solicitud';
            case NotificationType.REQUEST_PENDING_REVIEW:
                return 'Solicitud por revisar';
            default:
                return 'Nueva Notificación';
        }
    }
}
