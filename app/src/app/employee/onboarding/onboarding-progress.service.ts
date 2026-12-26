import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../auth/services/auth.service';
import { OnboardingProgressMap, TutorialId, TutorialStatus } from './onboarding.models';

@Injectable({ providedIn: 'root' })
export class OnboardingProgressService {
    private readonly apiUrl = `${environment.apiUrl}/onboarding/progress`;
    private readonly progressSubject = new BehaviorSubject<OnboardingProgressMap>({});
    private loadedForUserId: string | null = null;

    readonly progress$ = this.progressSubject.asObservable();

    constructor(private http: HttpClient, private authService: AuthService) { }

    /** Carga el progreso desde el backend. Devuelve false si falla. */
    async load(force = false): Promise<boolean> {
        const userId = this.authService.getCurrentUser()?.id ?? null;
        if (!userId) return false;
        // El servicio vive toda la sesión de la SPA: se recarga si cambió el usuario.
        if (!force && this.loadedForUserId === userId) return true;
        try {
            const progress = await firstValueFrom(this.http.get<OnboardingProgressMap>(this.apiUrl));
            this.progressSubject.next(progress ?? {});
            this.loadedForUserId = userId;
            return true;
        } catch (error) {
            console.error('Error loading onboarding progress:', error);
            return false;
        }
    }

    /** true si el progreso del usuario actual ya se cargó desde el backend. */
    hasLoadedForCurrentUser(): boolean {
        const userId = this.authService.getCurrentUser()?.id ?? null;
        return !!userId && this.loadedForUserId === userId;
    }

    getStatus(id: TutorialId): TutorialStatus {
        return this.progressSubject.value[id]?.status ?? 'PENDING';
    }

    /** Fecha de la primera finalización más antigua entre todos los tutoriales, o null si no hay ninguna. */
    getFirstCompletionDate(): Date | null {
        const times = Object.values(this.progressSubject.value)
            .filter(entry => entry?.status === 'COMPLETED')
            .map(entry => new Date(entry!.completedAt ?? entry!.updatedAt).getTime())
            .filter(time => !isNaN(time));
        return times.length ? new Date(Math.min(...times)) : null;
    }

    markCompleted(id: TutorialId): Promise<void> {
        return this.save(id, 'COMPLETED');
    }

    markSkipped(id: TutorialId): Promise<void> {
        return this.save(id, 'SKIPPED');
    }

    async reset(id: TutorialId): Promise<void> {
        const progress = await firstValueFrom(this.http.delete<OnboardingProgressMap>(`${this.apiUrl}/${id}`));
        this.progressSubject.next(progress ?? {});
    }

    private async save(id: TutorialId, status: 'COMPLETED' | 'SKIPPED'): Promise<void> {
        const progress = await firstValueFrom(
            this.http.put<OnboardingProgressMap>(this.apiUrl, { tutorialId: id, status })
        );
        this.progressSubject.next(progress ?? {});
    }
}
