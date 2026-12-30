import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { ManagedAreasService } from './managed-areas.service';

/** Solo los encargados de al menos un área entran a "Gestionar Solicitudes"; los demás vuelven al dashboard. */
export const managerGuard: CanActivateFn = () => {
    const router = inject(Router);
    const toDashboard = router.createUrlTree(['/employee/dashboard']);
    return inject(ManagedAreasService).getMine().pipe(
        map(areas => (areas.length > 0 ? true : toDashboard)),
        catchError(() => of(toDashboard))
    );
};
