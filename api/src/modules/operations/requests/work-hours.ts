import { BadRequestException } from '@nestjs/common';

/** Horario permitido para las horas de salida y regreso de los permisos (HH:MM, inclusive). */
export const WORK_HOURS = { min: '07:40', max: '16:40' } as const;

/**
 * Valida que la hora de salida y la de regreso (HH:MM, hora local del empleado) estén dentro del horario.
 * Las apps anteriores no envían estos campos; en ese caso no se valida.
 */
export function assertWithinWorkHours(exitTime?: string, returnTime?: string): void {
    for (const time of [exitTime, returnTime]) {
        if (time && (time < WORK_HOURS.min || time > WORK_HOURS.max)) {
            throw new BadRequestException(
                `Las horas deben estar entre ${WORK_HOURS.min} y ${WORK_HOURS.max}.`,
            );
        }
    }
}
