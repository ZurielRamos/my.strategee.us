import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { NotificationsService } from '../notifications.service';
import { RequestStatusChangedEvent } from '../interfaces/request-status-changed-event.interface';
import { REQUEST_TYPE_LABELS } from '../notification-template-keys';
import { NotificationType } from '../enums/notification-type.enum';
import { RequestType } from '@modules/operations/requests/enums/request-type.enum';
import { RequestStatus } from '@modules/operations/requests/enums/request-status.enum';

@Injectable()
export class RequestStatusListener {
    constructor(private readonly notificationsService: NotificationsService) {}

    @OnEvent('request.status.changed')
    async handleRequestStatusChange(event: RequestStatusChangedEvent): Promise<void> {
        const { request, previousStatus, newStatus } = event;

        const message = this.buildNotificationMessage(
            request.type,
            previousStatus,
            newStatus
        );

        await this.notificationsService.createNotification({
            type: NotificationType.REQUEST_STATUS_CHANGE,
            message,
            metadata: {
                requestType: request.type,
                previousStatus,
                newStatus,
                requestId: request.id,
                details: request.details,
                reviewerComment: request.reviewerComment,
                createdAt: request.createdAt,
            },
            employeeId: request.employeeId,
            requestId: request.id,
        });
    }

    /**
     * Construye un mensaje descriptivo de notificación basado en el tipo de solicitud y cambio de estado
     * @param requestType - Tipo de solicitud
     * @param previousStatus - Estado anterior
     * @param newStatus - Nuevo estado
     * @returns Mensaje descriptivo para la notificación
     */
    private buildNotificationMessage(
        requestType: RequestType,
        previousStatus: RequestStatus,
        newStatus: RequestStatus
    ): string {
        const requestName = REQUEST_TYPE_LABELS[requestType] || 'solicitud';

        // Generar mensaje según el nuevo estado
        switch (newStatus) {
            case RequestStatus.APPROVED:
                return `Tu solicitud de ${requestName} ha sido aprobada.`;
            
            case RequestStatus.REJECTED:
                return `Tu solicitud de ${requestName} ha sido rechazada.`;
            
            case RequestStatus.CANCELLED:
                return `Tu solicitud de ${requestName} ha sido cancelada.`;
            
            default:
                return `El estado de tu solicitud de ${requestName} ha cambiado.`;
        }
    }
}
