import { GiftedDayUsageStrategy } from './gifted-day-usage.strategy';

const mk = (available: number) => {
    const registered: any[] = [];
    const svc: any = {
        validateEligibility: async () => undefined,
        getEmployeeBalance: async () => ({ availableDays: available }),
        registerUsage: async (...args: any[]) => registered.push(args),
    };
    return { strategy: new GiftedDayUsageStrategy(svc), registered };
};
// Lunes 04/01/2027
const details = (override: any = {}) => ({ startDate: '2027-01-04', endDate: '2027-01-04', days: 1, reason: 'descanso', ...override });

describe('GiftedDayUsageStrategy: medio día', () => {
    it('medio día de un único día es válido y guarda 0.5', async () => {
        const { strategy } = mk(5);
        await expect(strategy.validate(details({ days: 0.5, halfDay: true }), 'e')).resolves.toBeUndefined();
        const saved = await strategy.processBeforeSave(details({ days: 0.5, halfDay: true }), 'e');
        expect(saved.days).toBe(0.5);
        expect(saved.balanceAfter).toBe(4.5);
    });

    it('el día completo sigue igual', async () => {
        const { strategy } = mk(5);
        await expect(strategy.validate(details(), 'e')).resolves.toBeUndefined();
        expect((await strategy.processBeforeSave(details(), 'e')).days).toBe(1);
    });

    it('medio día con un rango o en domingo se rechaza', async () => {
        const { strategy } = mk(5);
        await expect(strategy.validate(details({ endDate: '2027-01-05', days: 0.5, halfDay: true }), 'e')).rejects.toThrow('único día');
        await expect(
            strategy.validate(details({ startDate: '2027-01-03', endDate: '2027-01-03', days: 0.5, halfDay: true }), 'e'),
        ).rejects.toThrow('único día');
    });

    it('0.5 sin halfDay no coincide con los días hábiles', async () => {
        const { strategy } = mk(5);
        await expect(strategy.validate(details({ days: 0.5 }), 'e')).rejects.toThrow('no coinciden');
    });

    it('con saldo 0.5 se puede pedir medio día pero no el día completo', async () => {
        const { strategy } = mk(0.5);
        await expect(strategy.validate(details({ days: 0.5, halfDay: true }), 'e')).resolves.toBeUndefined();
        await expect(strategy.validate(details(), 'e')).rejects.toThrow('Saldo insuficiente');
    });

    it('al aprobar descuenta 0.5 del historial', async () => {
        const { strategy, registered } = mk(5);
        await strategy.onApprove({ id: 7, employeeId: 'e', details: { days: 0.5 } } as any);
        expect(registered).toEqual([['e', 0.5, 7]]);
    });

    it('0 días se rechaza', async () => {
        const { strategy } = mk(5);
        await expect(strategy.validate(details({ days: 0 }), 'e')).rejects.toThrow('Validación fallida');
    });
});
