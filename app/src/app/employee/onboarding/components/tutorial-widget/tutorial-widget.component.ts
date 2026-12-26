import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonIcon } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
    chevronDownOutline, sparklesOutline, documentTextOutline, personCircleOutline, keyOutline,
    calendarOutline, schoolOutline, checkmarkCircle, timeOutline, lockClosedOutline, playCircle, refreshOutline
} from 'ionicons/icons';
import { Subscription } from 'rxjs';
import { AuthService } from '../../../../auth/services/auth.service';
import { OnboardingProgressService } from '../../onboarding-progress.service';
import { OnboardingTourService } from '../../onboarding-tour.service';
import { OnboardingGateService } from '../../onboarding-gate.service';
import { TUTORIALS, TutorialDefinition, TutorialId, TutorialStatus } from '../../onboarding.models';

const COLLAPSED_KEY_PREFIX = 'onboarding.widgetCollapsed.';
/** La card sigue visible este tiempo después de completar el primer tutorial. */
const VISIBLE_MONTHS_AFTER_FIRST_COMPLETION = 3;

/**
 * Card flotante del dashboard con los tutoriales y su estado.
 * Se abre sola mientras haya tutoriales pendientes; el usuario puede minimizarla
 * a una píldora que sigue visible para retomarlos cuando quiera.
 */
@Component({
    selector: 'app-tutorial-widget',
    templateUrl: './tutorial-widget.component.html',
    styleUrls: ['./tutorial-widget.component.scss'],
    standalone: true,
    imports: [CommonModule, IonIcon]
})
export class TutorialWidgetComponent implements OnInit, OnDestroy {
    readonly tutorials: TutorialDefinition[] = TUTORIALS;
    statuses: Partial<Record<TutorialId, TutorialStatus>> = {};
    ready = false;
    /** true cuando pasaron los meses de gracia y no queda ningún tutorial pendiente. */
    expired = false;
    expanded = false;

    private sub?: Subscription;
    private collapsedKey = COLLAPSED_KEY_PREFIX;

    constructor(
        private progress: OnboardingProgressService,
        private authService: AuthService,
        public tour: OnboardingTourService,
        private gate: OnboardingGateService
    ) {
        addIcons({
            chevronDownOutline, sparklesOutline, documentTextOutline, personCircleOutline, keyOutline,
            calendarOutline, schoolOutline, checkmarkCircle, timeOutline, lockClosedOutline, playCircle, refreshOutline
        });
    }

    async ngOnInit() {
        const user = this.authService.getCurrentUser();
        if (!user?.employeeId) return;
        this.collapsedKey = COLLAPSED_KEY_PREFIX + user.id;

        this.ready = await this.progress.load();
        if (!this.ready) return;

        this.sub = this.progress.progress$.subscribe(() => this.refreshStatuses());
        this.refreshStatuses();
        // Se abre sola salvo que el usuario ya la haya minimizado en esta sesión.
        this.expanded = this.pendingCount > 0 && !sessionStorage.getItem(this.collapsedKey);
    }

    ngOnDestroy() {
        this.sub?.unsubscribe();
    }

    /** Tutorial obligatorio pendiente: la card no se puede minimizar y solo ofrece comenzarlo. */
    get locked(): boolean {
        return this.gate.isLockedSync();
    }

    get mandatoryTutorial(): TutorialDefinition | undefined {
        return this.tutorials.find(t => t.mandatory && t.available);
    }

    get availableCount(): number {
        return this.tutorials.filter(t => t.available).length;
    }

    get completedCount(): number {
        return this.tutorials.filter(t => t.available && this.statuses[t.id] === 'COMPLETED').length;
    }

    get pendingCount(): number {
        return this.availableCount - this.completedCount;
    }

    get percent(): number {
        return this.availableCount ? Math.round((this.completedCount / this.availableCount) * 100) : 0;
    }

    isCompleted(t: TutorialDefinition): boolean {
        return this.statuses[t.id] === 'COMPLETED';
    }

    toggle() {
        this.expanded = !this.expanded;
        if (this.expanded) {
            sessionStorage.removeItem(this.collapsedKey);
        } else {
            sessionStorage.setItem(this.collapsedKey, '1');
        }
    }

    start(t: TutorialDefinition) {
        if (!t.available || this.tour.isRunning) return;
        void this.tour.start(t.id);
    }

    private hasExpired(): boolean {
        // Si hay tutoriales nuevos sin completar, la card se mantiene para ofrecerlos.
        if (this.pendingCount > 0) return false;
        const first = this.progress.getFirstCompletionDate();
        if (!first) return false;
        const limit = new Date(first);
        limit.setMonth(limit.getMonth() + VISIBLE_MONTHS_AFTER_FIRST_COMPLETION);
        return Date.now() > limit.getTime();
    }

    private refreshStatuses() {
        const next: Partial<Record<TutorialId, TutorialStatus>> = {};
        for (const t of this.tutorials) next[t.id] = this.progress.getStatus(t.id);
        this.statuses = next;
        this.expired = this.hasExpired();
    }
}
