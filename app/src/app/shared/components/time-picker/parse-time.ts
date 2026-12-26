/** Horario permitido en los selectores de hora (HH:MM, inclusive). */
export const WORK_HOURS = { min: '07:40', max: '16:40' } as const;

/** true si la hora HH:MM está dentro de [min, max]. Las HH:MM se comparan bien como texto. */
export function isTimeInRange(time: string, min: string = WORK_HOURS.min, max: string = WORK_HOURS.max): boolean {
    return time >= min && time <= max;
}

/**
 * Convierte lo que escribe el usuario en una hora HH:MM (24 h), o null si no es una hora válida.
 * Acepta "8", "08", "830", "0830", "8:30", "8.30", "8h30", "2:30 pm", "2pm".
 */
export function parseTimeText(raw: string | null | undefined): string | null {
    const text = (raw ?? '').trim().toLowerCase();
    if (!text) return null;

    const meridiem = /(a\.?\s?m\.?|p\.?\s?m\.?)$/.exec(text)?.[1];
    const body = text.replace(/(a\.?\s?m\.?|p\.?\s?m\.?)$/, '').trim();

    let hours: number;
    let minutes: number;
    const parts = /^(\d{1,2})\s*[:.h]\s*(\d{1,2})?$/.exec(body);
    if (parts) {
        hours = +parts[1];
        minutes = parts[2] ? +parts[2] : 0;
        if (parts[2]?.length === 1) minutes *= 10; // "8:3" → 08:30
    } else if (/^\d{1,4}$/.test(body)) {
        if (body.length <= 2) {
            hours = +body;
            minutes = 0;
        } else {
            hours = +body.slice(0, body.length - 2);
            minutes = +body.slice(-2);
        }
    } else {
        return null;
    }

    if (meridiem) {
        if (hours < 1 || hours > 12) return null;
        const pm = meridiem.startsWith('p');
        hours = (hours % 12) + (pm ? 12 : 0);
    }
    if (hours > 23 || minutes > 59) return null;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/**
 * Máscara HH:MM para el texto que se está escribiendo: solo deja dígitos, pone los dos puntos sola
 * y no deja pasar horas mayores a 23 ni minutos mayores a 59.
 * "8" → "08", "083" → "08:3", "0830" → "08:30", "e23" → "23", "99" → "09".
 */
export function maskTimeText(raw: string | null | undefined): string {
    let digits = (raw ?? '').replace(/\D/g, '');
    // Un primer dígito de 3 a 9 solo puede ser una hora de un dígito: 8 → 08
    if (digits.length && +digits[0] > 2) digits = '0' + digits;
    digits = digits.slice(0, 4);

    let out = '';
    for (const d of digits) {
        const candidate = out + d;
        if (candidate.length === 2 && +candidate > 23) continue; // hora > 23
        if (candidate.length === 3 && +d > 5) continue; // minutos > 59
        out = candidate;
    }
    return out.length > 2 ? `${out.slice(0, 2)}:${out.slice(2)}` : out;
}
