import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateChild, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { ToastService } from '../../shared/services/toast.service';
import { OnboardingGateService } from './onboarding-gate.service';
import { OnboardingTourService } from './onboarding-tour.service';

/**
 * Rutas accesibles mientras el tutorial obligatorio está pendiente:
 * - el dashboard, donde se abre el tutorial;
 * - las capacitaciones obligatorias, que ya tienen su propio guard y no deben quedar en un bucle.
 */
const ALLOWED_PATHS = ['/employee/dashboard', '/employee/trainings'];

/** Impide navegar por la plataforma hasta completar el tutorial obligatorio. */
@Injectable({ providedIn: 'root' })
export class MandatoryTutorialGuard implements CanActivateChild {
    constructor(
        private gate: OnboardingGateService,
        private tour: OnboardingTourService,
        private router: Router,
        private toast: ToastService
    ) { }

    async canActivateChild(_route: ActivatedRouteSnapshot, state: RouterStateSnapshot): Promise<boolean | UrlTree> {
        // El propio tutorial navega por la plataforma mientras se ejecuta.
        if (this.tour.isRunning) return true;

        const path = state.url.split('?')[0];
        if (ALLOWED_PATHS.some(allowed => path === allowed || path.startsWith(`${allowed}/`))) return true;

        if (!(await this.gate.isLocked())) return true;

        void this.toast.info('Completa el tutorial de bienvenida para usar el resto de la plataforma.');
        return this.router.createUrlTree(['/employee/dashboard']);
    }
}
