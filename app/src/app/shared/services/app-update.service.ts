import { ApplicationRef, Injectable } from '@angular/core';
import { NavigationStart, Router } from '@angular/router';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { ToastController } from '@ionic/angular/standalone';
import { concat, filter, first, interval } from 'rxjs';
import { OnboardingTourService } from '../../employee/onboarding/onboarding-tour.service';

/** Cada cuánto se busca una versión nueva mientras la pestaña sigue abierta */
export const UPDATE_CHECK_INTERVAL_MS = 10 * 60 * 1000;
/** Al volver a la pestaña no se consulta de nuevo si ya se hizo hace menos de esto */
export const MIN_CHECK_GAP_MS = 60 * 1000;

/**
 * Mantiene la app al día en las pestañas que se dejan abiertas por horas o días.
 *
 * El service worker solo busca una versión nueva cuando se carga la página, y la nueva versión se descarga en
 * segundo plano pero no se activa hasta la siguiente carga. Con una pestaña abierta todo el día (o la semana),
 * el usuario seguía con la versión vieja y veía los errores ya corregidos, por ejemplo fechas un día antes.
 *
 * - Busca una versión nueva cada 10 minutos y al volver a la pestaña.
 * - Cuando hay una, avisa y la aplica en el siguiente cambio de sección (no se pierde nada: ya se está saliendo
 *   de la pantalla), o de inmediato si el usuario pulsa "Actualizar ahora".
 * - No recarga por su cuenta mientras corre un tutorial, que navega solo.
 */
@Injectable({ providedIn: 'root' })
export class AppUpdateService {
    private started = false;
    private updateReady = false;
    private lastCheck = 0;

    constructor(
        private swUpdate: SwUpdate,
        private router: Router,
        private appRef: ApplicationRef,
        private toastController: ToastController,
        private tour: OnboardingTourService,
    ) {}

    start(): void {
        // Desactivado en desarrollo y en la app nativa, donde no hay service worker
        if (this.started || !this.swUpdate.isEnabled) return;
        this.started = true;

        this.swUpdate.versionUpdates
            .pipe(filter((event): event is VersionReadyEvent => event.type === 'VERSION_READY'))
            .subscribe(() => void this.onVersionReady());

        // Si el service worker queda en un estado que no puede recuperar, lo único que sirve es recargar
        this.swUpdate.unrecoverable.subscribe(() => void this.applyAndReload());

        // Cada 10 minutos, una vez que la app está estable (así el temporizador no impide que lo esté)
        concat(this.appRef.isStable.pipe(first((stable) => stable)), interval(UPDATE_CHECK_INTERVAL_MS)).subscribe(
            () => void this.check(),
        );

        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible' && Date.now() - this.lastCheck >= MIN_CHECK_GAP_MS) {
                void this.check();
            }
        });

        // Aplica la actualización al cambiar de sección, cargando esa sección directamente con la versión nueva
        this.router.events
            .pipe(filter((event): event is NavigationStart => event instanceof NavigationStart))
            .subscribe((event) => {
                if (this.updateReady && !this.tour.isRunning) void this.applyAndReload(event.url);
            });
    }

    private async check(): Promise<void> {
        this.lastCheck = Date.now();
        try {
            await this.swUpdate.checkForUpdate();
        } catch {
            // Sin conexión o service worker aún sin registrar: se vuelve a intentar en el siguiente ciclo
        }
    }

    private async onVersionReady(): Promise<void> {
        if (this.updateReady) return;
        this.updateReady = true;
        const toast = await this.toastController.create({
            message: 'Hay una nueva versión de My Strategee. Se aplicará al cambiar de sección.',
            duration: 20000,
            position: 'bottom',
            buttons: [
                { text: 'Actualizar ahora', handler: () => void this.applyAndReload() },
                { icon: 'close', role: 'cancel' },
            ],
        });
        await toast.present();
    }

    /** Activa la versión descargada y recarga la página (en `url`, si se indica) para empezar a usarla. */
    private async applyAndReload(url?: string): Promise<void> {
        try {
            await this.swUpdate.activateUpdate();
        } catch {
            // Aun así se recarga: el service worker sirve la versión más reciente que tenga
        }
        if (url) {
            this.navigateTo(url);
        } else {
            this.reloadPage();
        }
    }

    // Separados para poder sustituirlos en las pruebas (window.location no se puede simular)
    protected navigateTo(url: string): void {
        window.location.assign(url);
    }

    protected reloadPage(): void {
        window.location.reload();
    }
}
