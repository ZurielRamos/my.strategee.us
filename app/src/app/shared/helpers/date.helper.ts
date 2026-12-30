/**
 * Fechas sin hora ("2027-01-02") y zonas horarias.
 *
 * `new Date("2027-01-02")` se interpreta como medianoche UTC. En una zona al oeste de UTC (Colombia es UTC−5)
 * eso es el 1 de enero a las 19:00, y al mostrarla aparece un día antes. Las fechas sin hora hay que leerlas
 * como fecha local; los instantes completos (createdAt, "2026-12-28T17:20:00.000Z") se dejan como están.
 */

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const MIDNIGHT_UTC = /^(\d{4})-(\d{2})-(\d{2})T00:00:00(?:\.0+)?Z?$/;

/** Convierte una fecha sin hora (YYYY-MM-DD, o medianoche UTC de esa fecha) en un Date local a las 00:00. */
export function parseDateOnly(value: string | Date | null | undefined): Date {
    if (value instanceof Date) return value;
    const text = (value ?? '').trim();
    const match = DATE_ONLY.exec(text) ?? MIDNIGHT_UTC.exec(text);
    if (match) return new Date(+match[1], +match[2] - 1, +match[3]);
    return new Date(text);
}

/** Fecha local como YYYY-MM-DD (lo que se manda a la API para fechas sin hora). */
export function toDateOnlyString(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

/** DD/MM/YYYY de una fecha sin hora o de un instante (en hora local). */
export function formatDateDMY(value: string | Date | null | undefined): string {
    const date = parseDateOnly(value);
    if (isNaN(date.getTime())) return '';
    return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
}
