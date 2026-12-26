import { Injectable } from '@angular/core';
import { AuthService } from '../../auth/services/auth.service';
import { OnboardingProgressService } from './onboarding-progress.service';
import { TUTORIALS, TutorialId } from './onboarding.models';

/** Si el tutorial obligatorio falla este número de veces en una sesión, se libera la navegación. */
const MAX_ABORTS = 2;

/**
 * Decide si el usuario debe completar el tutorial obligatorio antes de navegar por la plataforma.
 * Ante cualquier fallo (API sin el endpoint, sin red) deja pasar: nunca bloquea por un error nuestro.
 */
@Injectable({ providedIn: 'root' })
export class OnboardingGateService {
    private userKey: string | null = null;
    private autoStarted = false;
    private aborts = 0;
    private completedThisSession = new Set<TutorialId>();

    constructor(private authService: AuthService, private progress: OnboardingProgressService) { }

    /** Id del tutorial obligatorio, o null si no hay ninguno. */
    get mandatoryId(): TutorialId | null {
        return TUTORIALS.find(t => t.mandatory && t.available)?.id ?? null;
    }

    isMandatory(id: TutorialId): boolean {
        return id === this.mandatoryId;
    }

    /** Carga el progreso si hace falta y responde si el usuario está bloqueado. */
    async isLocked(): Promise<boolean> {
        const user = this.authService.getCurrentUser();
        if (!user?.employeeId || !this.mandatoryId) return false;
        const loaded = await this.progress.load();
        return loaded && this.isLockedSync();
    }

    /** Versión sin esperas; false hasta que el progreso esté cargado. */
    isLockedSync(): boolean {
        const id = this.mandatoryId;
        const user = this.authService.getCurrentUser();
        if (!id || !user?.employeeId) return false;
        this.resetIfUserChanged(user.id);
        if (!this.progress.hasLoadedForCurrentUser()) return false;
        if (this.aborts >= MAX_ABORTS) return false;
        return this.progress.getStatus(id) !== 'COMPLETED' && !this.completedThisSession.has(id);
    }

    /** true la primera vez que se pide en la sesión; el tutorial obligatorio se abre solo una vez. */
    consumeAutoStart(): boolean {
        const user = this.authService.getCurrentUser();
        if (!user) return false;
        this.resetIfUserChanged(user.id);
        if (this.autoStarted) return false;
        this.autoStarted = true;
        return true;
    }

    registerAbort(): void {
        this.syncUser();
        this.aborts++;
    }

    /** Respaldo si no se pudo guardar la finalización en el servidor: no bloquea de nuevo en esta sesión. */
    markCompletedForSession(id: TutorialId): void {
        this.syncUser();
        this.completedThisSession.add(id);
    }

    private syncUser(): void {
        const user = this.authService.getCurrentUser();
        if (user) this.resetIfUserChanged(user.id);
    }

    private resetIfUserChanged(userId: string): void {
        if (this.userKey === userId) return;
        this.userKey = userId;
        this.autoStarted = false;
        this.aborts = 0;
        this.completedThisSession.clear();
    }
}
