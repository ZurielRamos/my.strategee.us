import { formatDateDMY, parseDateOnly, toDateOnlyString } from './date.helper';

// Estas pruebas valen en cualquier zona horaria: el defecto era que "2027-01-02" se leía como medianoche UTC
// y, al este o al oeste de UTC, se mostraba el día anterior.
describe('date.helper', () => {
    it('una fecha sin hora se lee como esa fecha local, a las 00:00', () => {
        const date = parseDateOnly('2027-01-02');
        expect([date.getFullYear(), date.getMonth(), date.getDate(), date.getHours()]).toEqual([2027, 0, 2, 0]);
    });

    it('formatea una fecha sin hora sin correrla de día', () => {
        expect(formatDateDMY('2027-01-02')).toBe('02/01/2027');
        expect(formatDateDMY('2026-12-31')).toBe('31/12/2026');
        expect(formatDateDMY('2027-01-01')).toBe('01/01/2027');
    });

    it('una fecha sin hora serializada a medianoche UTC conserva su día', () => {
        expect(formatDateDMY('2027-01-02T00:00:00.000Z')).toBe('02/01/2027');
    });

    it('un instante con hora se convierte a la hora local del usuario', () => {
        const instant = '2026-12-28T17:20:00.000Z';
        const local = new Date(instant);
        const expected = `${String(local.getDate()).padStart(2, '0')}/${String(local.getMonth() + 1).padStart(2, '0')}/${local.getFullYear()}`;
        expect(formatDateDMY(instant)).toBe(expected);
    });

    it('valores vacíos o inválidos no rompen', () => {
        expect(formatDateDMY('')).toBe('');
        expect(formatDateDMY(null)).toBe('');
        expect(formatDateDMY(undefined)).toBe('');
        expect(formatDateDMY('no es una fecha')).toBe('');
    });

    it('toDateOnlyString arma YYYY-MM-DD con los componentes locales', () => {
        expect(toDateOnlyString(new Date(2027, 0, 2, 0, 0, 0))).toBe('2027-01-02');
        expect(toDateOnlyString(new Date(2026, 11, 31, 23, 59, 59))).toBe('2026-12-31');
        // ida y vuelta
        expect(toDateOnlyString(parseDateOnly('2027-03-09'))).toBe('2027-03-09');
    });
});
