import { PracticeKind, TourContext } from './onboarding-tour.types';
import { requestsTutorial } from './tutorials/requests.tutorial';

describe('requestsTutorial', () => {
    const ctxFor = (kind: PracticeKind, mandatory = false): TourContext => ({
        currentPath: () => '/employee/dashboard',
        waitForVisible: async () => null,
        waitUntil: async () => false,
        click: () => false,
        isMobile: () => false,
        isVisible: () => false,
        didWrite: () => false,
        notify: () => undefined,
        firstName: () => 'Ana',
        isMandatory: () => mandatory,
        practiceKind: () => kind
    });

    const ids = (kind: PracticeKind) => requestsTutorial(ctxFor(kind)).map(s => s.id);
    const step = (kind: PracticeKind, id: string) => requestsTutorial(ctxFor(kind)).find(s => s.id === id)!;

    it('contrato laboral: practica con Vacaciones', () => {
        expect(step('vacation', 'practice-open').element).toBe('[data-tour="card-vacation"] ion-card');
        expect(ids('vacation')).toContain('practice-date');
        expect(ids('vacation')).not.toContain('practice-reason');
    });

    it('prestación de servicios: practica con Días Obsequiados y pide el motivo', () => {
        expect(step('gifted', 'practice-open').element).toBe('[data-tour="card-gifted-day-usage"] ion-card');
        expect(step('gifted', 'practice-open').title).toContain('Días Obsequiados');
        const order = ids('gifted');
        expect(order.indexOf('practice-reason')).toBeGreaterThan(order.indexOf('practice-summary'));
        expect(order.indexOf('practice-reason')).toBeLessThan(order.indexOf('practice-submit'));
    });

    it('sin vacaciones ni días obsequiados: practica con Permiso Ordinario', () => {
        expect(step('permission', 'practice-open').element).toBe('[data-tour="card-permission"] ion-card');
        expect(ids('permission')).toContain('practice-form');
        expect(ids('permission')).not.toContain('practice-date');
    });

    it('no ofrece vacaciones en la práctica de quien no las tiene', () => {
        for (const kind of ['gifted', 'permission'] as PracticeKind[]) {
            const text = requestsTutorial(ctxFor(kind, true))
                .filter(s => ['welcome', 'practice-open'].includes(s.id))
                .map(s => `${s.title} ${s.description}`)
                .join(' ')
                .toLowerCase();
            expect(text).not.toContain('vacaciones');
        }
    });

    it('explica a quien tiene contrato por servicios por qué no hay vacaciones', () => {
        expect(step('gifted', 'catalog-others').description).toContain('prestación de servicios');
        expect(step('permission', 'catalog-others').description.toLowerCase()).not.toContain('vacaciones');
    });

    it('todos los caminos terminan en el resultado de la solicitud', () => {
        for (const kind of ['vacation', 'gifted', 'permission'] as PracticeKind[]) {
            const order = ids(kind);
            expect(order.indexOf('practice-submit')).toBeLessThan(order.indexOf('result'));
            expect(order[order.length - 1]).toBe('done');
        }
    });

    it('el mensaje de bienvenida obligatorio saluda por el nombre', () => {
        const welcome = requestsTutorial(ctxFor('vacation', true)).find(s => s.id === 'welcome')!;
        expect(welcome.title).toContain('Ana');
        expect(welcome.description).toContain('obligatorio');
    });
});
