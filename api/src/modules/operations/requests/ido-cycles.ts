/**
 * Ciclos (quincenas) del IDO: del 1 al 15 y del 16 al último día del mes.
 * Todas las fechas son 'YYYY-MM-DD' y se calculan en UTC para no depender de la zona horaria del servidor.
 */

/** Si el sábado cae a menos de estos días del inicio de su ciclo, se consulta el IDO del ciclo anterior. */
export const IDO_CYCLE_GRACE_DAYS = 5;

const DAY_MS = 86_400_000;

const toUtc = (date: string): number => Date.parse(`${date.substring(0, 10)}T00:00:00Z`);
const fmt = (ms: number): string => new Date(ms).toISOString().substring(0, 10);

/** Primer día del ciclo al que pertenece la fecha (día 1 o día 16). */
export function cycleStart(date: string): string {
    const d = new Date(toUtc(date));
    const day = d.getUTCDate() >= 16 ? 16 : 1;
    return fmt(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), day));
}

/** Último día del ciclo anterior al de la fecha (día 15 o último día del mes anterior). */
export function previousCycleDate(date: string): string {
    return fmt(toUtc(cycleStart(date)) - DAY_MS);
}

/** Días transcurridos desde el inicio del ciclo (0 el día 1 o el 16). */
export function daysFromCycleStart(date: string): number {
    return Math.round((toUtc(date) - toUtc(cycleStart(date))) / DAY_MS);
}

/**
 * Ciclo cuyo IDO se usa para un sábado solicitado. Es la misma regla que aplica la API de IDO con
 * `sabado: true`: el ciclo anterior al que contiene (fecha − 5 días). Así, un sábado a menos de 5 días
 * del inicio de su ciclo se evalúa con un ciclo más atrás.
 * Devuelve el último día de ese ciclo, para consultarlo con `sabado: false`.
 */
export function idoTargetCycleDate(requestedDate: string): string {
    const shifted = fmt(toUtc(requestedDate) - IDO_CYCLE_GRACE_DAYS * DAY_MS);
    return previousCycleDate(shifted);
}
