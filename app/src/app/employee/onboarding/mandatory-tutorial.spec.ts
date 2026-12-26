import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { AuthService } from '../../auth/services/auth.service';
import { ToastService } from '../../shared/services/toast.service';
import { OnboardingGateService } from './onboarding-gate.service';
import { OnboardingProgressService } from './onboarding-progress.service';
import { OnboardingTourService } from './onboarding-tour.service';
import { MandatoryTutorialGuard } from './mandatory-tutorial.guard';
import { TutorialId, TutorialStatus } from './onboarding.models';

describe('Tutorial obligatorio', () => {
    let user: any;
    let loadOk: boolean;
    let status: TutorialStatus;
    let tourRunning: boolean;

    const fakeProgress = {
        load: async () => loadOk,
        hasLoadedForCurrentUser: () => loadOk,
        getStatus: (_id: TutorialId) => status
    };

    beforeEach(() => {
        user = { id: 'u1', employeeId: 'e1' };
        loadOk = true;
        status = 'PENDING';
        tourRunning = false;

        TestBed.configureTestingModule({
            providers: [
                provideRouter([]),
                { provide: AuthService, useValue: { getCurrentUser: () => user } },
                { provide: OnboardingProgressService, useValue: fakeProgress },
                { provide: OnboardingTourService, useValue: { get isRunning() { return tourRunning; } } },
                { provide: ToastService, useValue: { info: async () => undefined } }
            ]
        });
    });

    describe('OnboardingGateService', () => {
        it('bloquea a un empleado que no completó el tutorial', async () => {
            expect(await TestBed.inject(OnboardingGateService).isLocked()).toBeTrue();
        });

        it('trata el tutorial omitido como no completado', async () => {
            status = 'SKIPPED';
            expect(await TestBed.inject(OnboardingGateService).isLocked()).toBeTrue();
        });

        it('no bloquea a quien ya lo completó', async () => {
            status = 'COMPLETED';
            expect(await TestBed.inject(OnboardingGateService).isLocked()).toBeFalse();
        });

        it('no bloquea si el progreso no se pudo cargar (API sin el endpoint)', async () => {
            loadOk = false;
            expect(await TestBed.inject(OnboardingGateService).isLocked()).toBeFalse();
        });

        it('no bloquea a usuarios sin empleado asociado', async () => {
            user = { id: 'u2', employeeId: null };
            expect(await TestBed.inject(OnboardingGateService).isLocked()).toBeFalse();
        });

        it('libera la navegación tras dos fallos del tutorial en la sesión', async () => {
            const gate = TestBed.inject(OnboardingGateService);
            gate.registerAbort();
            expect(await gate.isLocked()).toBeTrue();
            gate.registerAbort();
            expect(await gate.isLocked()).toBeFalse();
        });

        it('no vuelve a bloquear si la finalización no pudo guardarse', async () => {
            const gate = TestBed.inject(OnboardingGateService);
            gate.markCompletedForSession('requests');
            expect(await gate.isLocked()).toBeFalse();
        });

        it('abre el tutorial solo una vez por usuario y sesión', () => {
            const gate = TestBed.inject(OnboardingGateService);
            expect(gate.consumeAutoStart()).toBeTrue();
            expect(gate.consumeAutoStart()).toBeFalse();
            user = { id: 'u3', employeeId: 'e3' };
            expect(gate.consumeAutoStart()).toBeTrue();
        });
    });

    describe('MandatoryTutorialGuard', () => {
        const run = (url: string) =>
            TestBed.inject(MandatoryTutorialGuard).canActivateChild({} as any, { url } as any);

        it('redirige al dashboard cuando está bloqueado', async () => {
            const result = await run('/employee/requests');
            expect(result instanceof UrlTree).toBeTrue();
            expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/employee/dashboard');
        });

        it('permite el dashboard y las capacitaciones', async () => {
            expect(await run('/employee/dashboard')).toBeTrue();
            expect(await run('/employee/trainings/12')).toBeTrue();
        });

        it('permite navegar mientras el tutorial se ejecuta', async () => {
            tourRunning = true;
            expect(await run('/employee/requests')).toBeTrue();
        });

        it('permite navegar cuando ya completó el tutorial', async () => {
            status = 'COMPLETED';
            expect(await run('/employee/tasks?x=1')).toBeTrue();
        });
    });
});
