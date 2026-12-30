import { RequestType } from './enums/request-type.enum';

/**
 * Tipos de solicitud que un encargado de área no gestiona (ni ve, ni aprueba, ni le avisan):
 * - DOCUMENT: cartas y certificados que emite Recursos Humanos adjuntando el archivo.
 * - COMPENSATED_TIME_ACCUMULATION: solo los administradores la gestionan desde su panel.
 */
export const MANAGER_EXCLUDED_TYPES: RequestType[] = [
    RequestType.DOCUMENT,
    RequestType.COMPENSATED_TIME_ACCUMULATION,
];
