import { Subject, of } from 'rxjs';
import { NavigationStart } from '@angular/router';
import { AppUpdateService, MIN_CHECK_GAP_MS, UPDATE_CHECK_INTERVAL_MS } from './app-update.service';

/** Sustituye la recarga real de la página para poder comprobar a dónde se habría ido. */
class TestableAppUpdateService extends AppUpdateService {
    navigations: string[] = [];
    reloads = 0;
    protected override navigateTo(url: string): void { this.navigations.push(url); }
    protected override reloadPage(): void { this.reloads++; }
}

describe('AppUpdateService', () => {
    let versionUpdates: Subject<any>;
    let unrecoverable: Subject<any>;
    let routerEvents: Subject<any>;
    let swUpdate: any;
    let toast: { present: jasmine.Spy };
    let toastController: any;
    let tour: { isRunning: boolean };
    let service: TestableAppUpdateService;
    let nextNavId: number;

    // El reloj simulado de Jasmine bloquea setTimeout: se espera dejando correr las promesas pendientes
    const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
    const create = (enabled = true) => {
        swUpdate = {
            isEnabled: enabled,
            versionUpdates,
            unrecoverable,
            checkForUpdate: jasmine.createSpy('checkForUpdate').and.resolveTo(false),
            activateUpdate: jasmine.createSpy('activateUpdate').and.resolveTo(true),
        };
        service = new TestableAppUpdateService(
            swUpdate,
            { events: routerEvents } as any,
            { isStable: of(true) } as any,
            toastController,
            tour as any,
        );
    };
    const versionReady = () => versionUpdates.next({ type: 'VERSION_READY', currentVersion: {}, latestVersion: {} });
    const navigate = (url: string) => routerEvents.next(new NavigationStart(nextNavId++, url));

    beforeEach(() => {
        jasmine.clock().install();
        versionUpdates = new Subject();
        unrecoverable = new Subject();
        routerEvents = new Subject();
        toast = { present: jasmine.createSpy('present').and.resolveTo() };
        toastController = { create: jasmine.createSpy('create').and.resolveTo(toast) };
        tour = { isRunning: false };
        nextNavId = 1;
    });

    afterEach(() => jasmine.clock().uninstall());

    it('no hace nada si el service worker está desactivado (desarrollo, app nativa)', async () => {
        create(false);
        service.start();
        jasmine.clock().tick(UPDATE_CHECK_INTERVAL_MS * 3);
        versionReady();
        await flush();
        expect(swUpdate.checkForUpdate).not.toHaveBeenCalled();
        expect(toastController.create).not.toHaveBeenCalled();
    });

    it('busca una versión nueva al arrancar y cada 10 minutos', () => {
        create();
        service.start();
        expect(swUpdate.checkForUpdate).toHaveBeenCalledTimes(1);
        jasmine.clock().tick(UPDATE_CHECK_INTERVAL_MS);
        expect(swUpdate.checkForUpdate).toHaveBeenCalledTimes(2);
        jasmine.clock().tick(UPDATE_CHECK_INTERVAL_MS * 2);
        expect(swUpdate.checkForUpdate).toHaveBeenCalledTimes(4);
    });

    it('start() se puede llamar varias veces sin duplicar las revisiones', () => {
        create();
        service.start();
        service.start();
        expect(swUpdate.checkForUpdate).toHaveBeenCalledTimes(1);
    });

    it('un fallo al buscar (sin conexión) no rompe nada', async () => {
        create();
        swUpdate.checkForUpdate.and.rejectWith(new Error('offline'));
        service.start();
        await flush();
        jasmine.clock().tick(UPDATE_CHECK_INTERVAL_MS);
        expect(swUpdate.checkForUpdate).toHaveBeenCalledTimes(2);
    });

    describe('al volver a la pestaña', () => {
        let visibility: jasmine.Spy;
        beforeEach(() => {
            visibility = spyOnProperty(document, 'visibilityState', 'get').and.returnValue('visible');
        });

        it('busca si hace más de un minuto de la última revisión', () => {
            jasmine.clock().mockDate(new Date(2027, 0, 1, 8, 0, 0));
            create();
            service.start();
            expect(swUpdate.checkForUpdate).toHaveBeenCalledTimes(1);
            jasmine.clock().tick(MIN_CHECK_GAP_MS + 1);
            document.dispatchEvent(new Event('visibilitychange'));
            expect(swUpdate.checkForUpdate).toHaveBeenCalledTimes(2);
        });

        it('no busca de nuevo si se revisó hace poco', () => {
            jasmine.clock().mockDate(new Date(2027, 0, 1, 8, 0, 0));
            create();
            service.start();
            jasmine.clock().tick(10_000);
            document.dispatchEvent(new Event('visibilitychange'));
            expect(swUpdate.checkForUpdate).toHaveBeenCalledTimes(1);
        });

        it('no busca si la pestaña pasa a segundo plano', () => {
            jasmine.clock().mockDate(new Date(2027, 0, 1, 8, 0, 0));
            create();
            service.start();
            jasmine.clock().tick(MIN_CHECK_GAP_MS + 1);
            visibility.and.returnValue('hidden');
            document.dispatchEvent(new Event('visibilitychange'));
            expect(swUpdate.checkForUpdate).toHaveBeenCalledTimes(1);
        });
    });

    describe('cuando hay una versión lista', () => {
        beforeEach(() => {
            create();
            service.start();
        });

        it('avisa una sola vez, con el botón "Actualizar ahora"', async () => {
            versionReady();
            versionReady();
            await flush();
            expect(toastController.create).toHaveBeenCalledTimes(1);
            const options = toastController.create.calls.mostRecent().args[0];
            expect(options.message).toContain('nueva versión');
            expect(options.buttons.some((b: any) => b.text === 'Actualizar ahora')).toBeTrue();
            expect(toast.present).toHaveBeenCalledTimes(1);
        });

        it('"Actualizar ahora" activa la versión y recarga la página', async () => {
            versionReady();
            await flush();
            const button = toastController.create.calls.mostRecent().args[0].buttons.find((b: any) => b.text === 'Actualizar ahora');
            button.handler();
            await flush();
            expect(swUpdate.activateUpdate).toHaveBeenCalled();
            expect(service.reloads).toBe(1);
            expect(service.navigations).toEqual([]);
        });

        it('al cambiar de sección la aplica y carga esa sección con la versión nueva', async () => {
            versionReady();
            await flush();
            navigate('/employee/requests');
            await flush();
            expect(swUpdate.activateUpdate).toHaveBeenCalled();
            expect(service.navigations).toEqual(['/employee/requests']);
            expect(service.reloads).toBe(0);
        });

        it('sin versión nueva, cambiar de sección no recarga nada', async () => {
            navigate('/employee/requests');
            await flush();
            expect(swUpdate.activateUpdate).not.toHaveBeenCalled();
            expect(service.navigations).toEqual([]);
            expect(service.reloads).toBe(0);
        });

        it('no recarga por su cuenta mientras corre un tutorial', async () => {
            versionReady();
            await flush();
            tour.isRunning = true;
            navigate('/employee/requests');
            await flush();
            expect(service.navigations).toEqual([]);
            expect(swUpdate.activateUpdate).not.toHaveBeenCalled();
            // Al terminar el tutorial, la siguiente navegación sí la aplica
            tour.isRunning = false;
            navigate('/employee/dashboard');
            await flush();
            expect(service.navigations).toEqual(['/employee/dashboard']);
        });

        it('si activar la versión falla, igualmente recarga', async () => {
            swUpdate.activateUpdate.and.rejectWith(new Error('x'));
            versionReady();
            await flush();
            navigate('/employee/tasks');
            await flush();
            expect(service.navigations).toEqual(['/employee/tasks']);
        });

        it('ignora los demás eventos de versión', async () => {
            versionUpdates.next({ type: 'VERSION_DETECTED', version: {} });
            versionUpdates.next({ type: 'NO_NEW_VERSION_DETECTED', version: {} });
            versionUpdates.next({ type: 'VERSION_INSTALLATION_FAILED', version: {}, error: 'x' });
            await flush();
            expect(toastController.create).not.toHaveBeenCalled();
        });
    });

    it('si el service worker queda en estado irrecuperable, recarga la página', async () => {
        create();
        service.start();
        unrecoverable.next({ type: 'UNRECOVERABLE_STATE', reason: 'hash mismatch' });
        await flush();
        expect(service.reloads).toBe(1);
    });
});
