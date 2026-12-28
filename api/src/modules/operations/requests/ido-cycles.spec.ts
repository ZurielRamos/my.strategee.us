import { of } from 'rxjs';
import { cycleStart, daysFromCycleStart, idoTargetCycleDate, previousCycleDate } from './ido-cycles';
import { BenefitStrategy } from './strategies/benefit.strategy';

describe('ciclos del IDO', () => {
    it('calcula inicio del ciclo y fecha del ciclo anterior', () => {
        expect(cycleStart('2027-01-09')).toBe('2027-01-01');
        expect(cycleStart('2027-01-16')).toBe('2027-01-16');
        expect(cycleStart('2026-12-31')).toBe('2026-12-16');
        expect(previousCycleDate('2027-01-09')).toBe('2026-12-31');
        expect(previousCycleDate('2027-01-20')).toBe('2027-01-15');
        expect(previousCycleDate('2027-03-02')).toBe('2027-02-28');
        expect(daysFromCycleStart('2027-01-05')).toBe(4);
    });

    // Casos medidos contra la API real con sabado=true (fecha → quincena devuelta)
    it('el ciclo objetivo coincide con lo que devuelve la API con sabado=true', () => {
        expect(cycleStart(idoTargetCycleDate('2026-12-31'))).toBe('2026-12-01'); // DICIEMBRE 1
        expect(cycleStart(idoTargetCycleDate('2026-12-20'))).toBe('2026-11-16'); // NOVIEMBRE 2 (a 4 días del inicio)
        expect(cycleStart(idoTargetCycleDate('2026-12-16'))).toBe('2026-11-16'); // NOVIEMBRE 2
        expect(cycleStart(idoTargetCycleDate('2026-12-10'))).toBe('2026-11-16'); // NOVIEMBRE 2
        expect(cycleStart(idoTargetCycleDate('2026-12-01'))).toBe('2026-11-01'); // NOVIEMBRE 1
        expect(cycleStart(idoTargetCycleDate('2027-01-09'))).toBe('2026-12-16'); // DICIEMBRE 2
        expect(cycleStart(idoTargetCycleDate('2027-01-02'))).toBe('2026-12-01'); // DICIEMBRE 1
    });
});

describe('BenefitStrategy: validación de IDO', () => {
    const employee = { corporateEmail: 'a@strategee.us', idoLimit: 85 };
    const make = (responses: Record<string, any>) => {
        const calls: string[] = [];
        const http = {
            post: (_url: string, body: any) => {
 calls.push(`${body.fecha_solicitud}${body.sabado ? 'S' : ''}`);
                return of({ data: responses[`${body.fecha_solicitud}${body.sabado ? 'S' : ''}`] ?? { result: false, Response: { message: 'No hay un período activo de acuerdo a la fecha de solicitud enviada.' } } });
            },
        };
        const s = new BenefitStrategy({} as any, {} as any, http as any, { findOne: async () => employee } as any);
        return { run: (date: string) => (s as any).validateIdoRequirement('e', date), calls };
    };
    const ok = (ido: string) => ({ result: true, Response: { quincena: 'X', ido } });

    beforeAll(() => jest.useFakeTimers().setSystemTime(new Date('2026-12-27T15:00:00Z')));
    afterAll(() => jest.useRealTimers());

    it('con período activo usa la respuesta de la API (sabado=true)', async () => {
        const t = make({ '2026-12-31S': ok('90') });
        await expect(t.run('2026-12-31')).resolves.toBeUndefined();
        expect(t.calls).toEqual(['2026-12-31S']);
    });

    it('sin período activo consulta el ciclo objetivo (DICIEMBRE 2 para el 09/01)', async () => {
        const t = make({ '2026-12-31': ok('90') });
        await expect(t.run('2027-01-09')).resolves.toBeUndefined();
        expect(t.calls).toEqual(['2027-01-09S', '2026-12-31']);
    });

    it('sábado lejano: parte del ciclo actual y retrocede si tampoco existe', async () => {
        const t = make({ '2026-12-15': ok('90') });
        await expect(t.run('2027-02-13')).resolves.toBeUndefined();
        expect(t.calls).toEqual(['2027-02-13S', '2026-12-27', '2026-12-15']);
    });

    it('si no encuentra ningún período, responde un error claro', async () => {
        const t = make({});
        await expect(t.run('2027-01-09')).rejects.toThrow('No hay un período de IDO activo');
    });

    it('rechaza si el IDO no supera el límite', async () => {
        const t = make({ '2026-12-31': ok('80') });
        await expect(t.run('2027-01-09')).rejects.toThrow('no supera el límite');
    });
});
