import { NotificationType } from './enums/notification-type.enum';
import { RequestType } from '@modules/operations/requests/enums/request-type.enum';

/** Nombres legibles de cada tipo de solicitud, usados en mensajes y plantillas de WhatsApp. */
export const REQUEST_TYPE_LABELS: Record<RequestType, string> = {
    [RequestType.VACATION]: 'vacaciones',
    [RequestType.DOCUMENT]: 'documento',
    [RequestType.MEETING]: 'reunión',
    [RequestType.BENEFIT]: 'beneficio',
    [RequestType.BIRTHDAY]: 'cumpleaños',
    [RequestType.ORDINARY_PERMISSION]: 'permiso ordinario',
    [RequestType.SICK_LEAVE]: 'incapacidad médica',
    [RequestType.MEDICAL_APPOINTMENT]: 'cita médica',
    [RequestType.COMPENSATED_TIME_ACCUMULATION]: 'acumulación de tiempo compensado',
    [RequestType.COMPENSATED_TIME_USAGE]: 'uso de tiempo compensado',
    [RequestType.ENERGYZE_DAY_ACCUMULATION]: 'acumulación de día Energyze',
    [RequestType.ENERGYZE_DAY_USAGE]: 'uso de día Energyze',
    [RequestType.GIFTED_DAY_USAGE]: 'días obsequiados por servicios',
};

/**
 * Claves a las que se puede asignar una plantilla de WhatsApp. `TIPO:VARIANTE` permite una plantilla
 * distinta por variante (para solicitudes, el estado nuevo). Si no hay plantilla para la variante,
 * se usa la del tipo sin variante.
 */
export const NOTIFICATION_TEMPLATE_KEYS: Array<{ key: string; label: string }> = [
    { key: NotificationType.REQUEST_STATUS_CHANGE, label: 'Solicitud: cualquier cambio de estado (respaldo)' },
    { key: `${NotificationType.REQUEST_STATUS_CHANGE}:APPROVED`, label: 'Solicitud aprobada' },
    { key: `${NotificationType.REQUEST_STATUS_CHANGE}:REJECTED`, label: 'Solicitud rechazada' },
    { key: `${NotificationType.REQUEST_STATUS_CHANGE}:CANCELLED`, label: 'Solicitud cancelada' },
    { key: NotificationType.REQUEST_PENDING_REVIEW, label: 'Solicitud nueva por revisar (encargados de área)' },
];
