import { FormBuilder } from '@angular/forms';
import { of } from 'rxjs';
import { RequestGiftedDayUsageModalComponent } from './request-gifted-day-usage-modal.component';

// Fechas locales, como las crea el calendario. Jueves 31/12/2026; lunes 4 y martes 5/1/2027.
const THU = new Date(2026, 11, 31);
const MON = new Date(2027, 0, 4);
const TUE = new Date(2027, 0, 5);
const period = (start: Date, end: Date) => ({ startDate: start.toISOString(), endDate: end.toISOString() });

describe('RequestGiftedDayUsageModalComponent', () => {
    let sent: any[];
    let c: RequestGiftedDayUsageModalComponent;

    const open = (availableDays: number) => {
        sent = [];
        const requests: any = { createRequest: (dto: any) => (sent.push(dto), of({ id: 1 })) };
        const modal: any = { dismiss: jasmine.createSpy('dismiss') };
        const toast: any = { success: () => Promise.resolve(), error: () => Promise.resolve() };
        c = new RequestGiftedDayUsageModalComponent(new FormBuilder(), modal, requests, toast);
        c.giftedDaysBalance = { availableDays, isEligible: true } as any;
        c.ngOnInit();
    };
    const pick = (start: Date, end: Date) => {
        c.requestForm.patchValue({ dateRange: period(start, end) });
        c.onDateChange(period(start, end) as any);
    };

    describe('con solo 0.5 días disponibles', () => {
        beforeEach(() => open(0.5));

        it('"Medio día" viene elegido desde que se abre', () => {
            expect(c.onlyHalfDayLeft).toBeTrue();
            expect(c.isHalfDay).toBeTrue();
        });

        it('se puede elegir el mismo día en el calendario', () => {
            expect(c.isDateExceedingQuota(THU, { start: THU, end: null })).toBeFalse();
        });

        it('no se puede elegir un segundo día', () => {
            expect(c.isDateExceedingQuota(TUE, { start: MON, end: null })).toBeTrue();
            expect(c.isDateExceedingQuota(MON, { start: TUE, end: null })).toBeTrue();
        });

        it('al elegir un día queda en medio día, sin error', () => {
            pick(THU, THU);
            expect(c.isHalfDay).toBeTrue();
            expect(c.requestedDays).toBe(0.5);
            expect(c.errorMessage).toBe('');
        });

        it('no se puede cambiar a día completo', () => {
            pick(THU, THU);
            // El botón está deshabilitado en la vista; y aunque se llamara, volver a elegir el día lo deja en medio día
            pick(THU, THU);
            expect(c.isHalfDay).toBeTrue();
        });

        it('envía 0.5 con halfDay', () => {
            c.requestForm.patchValue({ reason: 'Medio día de fin de año' });
            pick(THU, THU);
            void c.onConfirm();
            expect(sent.length).toBe(1);
            expect(sent[0].details).toEqual({
                startDate: '2026-12-31', endDate: '2026-12-31', days: 0.5, halfDay: true, reason: 'Medio día de fin de año',
            });
        });
    });

    describe('con 1 día o más', () => {
        it('abre en día completo y un solo día se envía como 1', () => {
            open(3);
            expect(c.onlyHalfDayLeft).toBeFalse();
            expect(c.isHalfDay).toBeFalse();
            c.requestForm.patchValue({ reason: 'Descanso personal' });
            pick(MON, MON);
            void c.onConfirm();
            expect(sent[0].details).toEqual({ startDate: '2027-01-04', endDate: '2027-01-04', days: 1, reason: 'Descanso personal' });
        });

        it('con 1 día se puede el mismo día pero no dos', () => {
            open(1);
            expect(c.isDateExceedingQuota(MON, { start: MON, end: null })).toBeFalse();
            expect(c.isDateExceedingQuota(TUE, { start: MON, end: null })).toBeTrue();
        });

        it('si el período pasa a varios días, vuelve a día completo', () => {
            open(5);
            pick(MON, MON);
            c.setHalfDay(true);
            expect(c.requestedDays).toBe(0.5);
            pick(MON, TUE);
            expect(c.isHalfDay).toBeFalse();
            expect(c.requestedDays).toBe(2);
        });

        it('cuenta días hábiles: lunes a sábado sí, domingo no', () => {
            open(6);
            expect(c.isDateExceedingQuota(new Date(2027, 0, 9), { start: MON, end: null })).toBeFalse(); // 6 hábiles
            expect(c.isDateExceedingQuota(new Date(2027, 0, 11), { start: MON, end: null })).toBeTrue(); // 7 hábiles
        });
    });

    describe('con menos de 2 días disponibles (1 o 1.5)', () => {
        for (const available of [1, 1.5]) {
            it(`con ${available}: solo se puede elegir el mismo día, aunque el rango tenga un solo día hábil`, () => {
                open(available);
                expect(c.onlySingleDayAllowed).toBeTrue();
                expect(c.isDateExceedingQuota(MON, { start: MON, end: null })).toBeFalse();
                expect(c.isDateExceedingQuota(TUE, { start: MON, end: null })).toBeTrue();
                // sábado 2 → domingo 3: un solo día hábil, pero son dos días distintos
                expect(c.isDateExceedingQuota(new Date(2027, 0, 3), { start: new Date(2027, 0, 2), end: null })).toBeTrue();
            });

            it(`con ${available}: arranca en día completo y se puede cambiar a medio día`, () => {
                open(available);
                expect(c.onlyHalfDayLeft).toBeFalse();
                pick(MON, MON);
                expect(c.isHalfDay).toBeFalse();
                expect(c.requestedDays).toBe(1);
                c.setHalfDay(true);
                expect(c.requestedDays).toBe(0.5);
            });
        }
    });

    it('con 2 días o más se pueden elegir rangos', () => {
        open(2);
        expect(c.onlySingleDayAllowed).toBeFalse();
        expect(c.isDateExceedingQuota(TUE, { start: MON, end: null })).toBeFalse();
    });

    it('con menos de 0.5 días no se puede elegir ningún día', () => {
        open(0.4);
        expect(c.onlyHalfDayLeft).toBeFalse();
        expect(c.isDateExceedingQuota(THU, { start: THU, end: null })).toBeTrue();
    });
});
