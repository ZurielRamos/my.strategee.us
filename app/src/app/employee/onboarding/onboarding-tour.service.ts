import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { ModalController, PopoverController } from '@ionic/angular/standalone';
import { driver, Driver, PopoverDOM } from 'driver.js';
import confetti from 'canvas-confetti';
import { addIcons } from 'ionicons';
import {
    sparklesOutline, documentTextOutline, timeOutline, filterOutline, addCircleOutline,
    giftOutline, albumsOutline, airplaneOutline, calendarOutline, calculatorOutline,
    paperPlaneOutline, checkmarkCircleOutline, notificationsOutline, trophyOutline,
    personCircleOutline, personOutline, createOutline, saveOutline, alertCircleOutline, peopleOutline, medkitOutline
} from 'ionicons/icons';
import { ToastService } from '../../shared/services/toast.service';
import { OnboardingDemoService } from './onboarding-demo.service';
import { OnboardingProgressService } from './onboarding-progress.service';
import { TutorialId } from './onboarding.models';
import { TourContext, TourStep, TutorialScript } from './onboarding-tour.types';
import { requestsTutorial } from './tutorials/requests.tutorial';
import { profileTutorial } from './tutorials/profile.tutorial';

const SCRIPTS: Partial<Record<TutorialId, TutorialScript>> = {
    requests: requestsTutorial,
    profile: profileTutorial
};

const POLL_MS = 50;
/** Frames consecutivos con la misma posición para considerar que terminó una animación. */
const STABLE_FRAMES = 3;
const DEFAULT_WAIT_MS = 6000;
const HOME_ROUTE = '/employee/dashboard';

@Injectable({ providedIn: 'root' })
export class OnboardingTourService {
    private driverInstance?: Driver;
    private steps: TourStep[] = [];
    private history: number[] = [];
    private currentIndex = -1;
    private tutorialId?: TutorialId;
    private running = false;
    private pulsedElement: Element | null = null;
    /** Se incrementa en cada cambio de paso o cierre para invalidar esperas pendientes. */
    private token = 0;

    private readonly ctx: TourContext = {
        currentPath: () => this.router.url.split('?')[0],
        waitForVisible: (selector, timeoutMs) => this.waitForVisible(selector, timeoutMs),
        waitUntil: (condition, cancelled, timeoutMs) => this.waitUntil(condition, cancelled, timeoutMs),
        click: (selector) => {
            const el = this.findVisible(selector) as HTMLElement | null;
            el?.click();
            return !!el;
        },
        isMobile: () => window.innerWidth < 768,
        isVisible: (selector) => this.findVisible(selector) !== null,
        didWrite: (key) => this.demo.didWrite(key),
        notify: (message) => { void this.toast.info(message); }
    };

    constructor(
        private router: Router,
        private modalCtrl: ModalController,
        private popoverCtrl: PopoverController,
        private demo: OnboardingDemoService,
        private progress: OnboardingProgressService,
        private toast: ToastService
    ) {
        addIcons({
            sparklesOutline, documentTextOutline, timeOutline, filterOutline, addCircleOutline,
            giftOutline, albumsOutline, airplaneOutline, calendarOutline, calculatorOutline,
            paperPlaneOutline, checkmarkCircleOutline, notificationsOutline, trophyOutline,
            personCircleOutline, personOutline, createOutline, saveOutline, alertCircleOutline, peopleOutline, medkitOutline
        });
    }

    get isRunning(): boolean {
        return this.running;
    }

    async start(id: TutorialId): Promise<void> {
        const script = SCRIPTS[id];
        if (!script || this.running) return;

        this.running = true;
        this.tutorialId = id;
        this.steps = script(this.ctx);
        this.history = [];
        this.currentIndex = -1;
        this.demo.activate();
        this.driverInstance = this.createDriver();

        await this.show(0);
    }

    // ---------------------------------------------------------------- flow

    private async show(index: number, direction: 1 | -1 = 1): Promise<void> {
        const token = ++this.token;

        if (index >= this.steps.length) {
            await this.finish('completed');
            return;
        }
        if (index < 0) index = 0;

        const step = this.steps[index];
        const routeChanged = !!step.route && this.ctx.currentPath() !== step.route;

        const activeElement = this.driverInstance?.getActiveElement();
        const staleHighlight = !!activeElement && !activeElement.isConnected;

        if (routeChanged || staleHighlight) {
            // Se cierra la tarjeta anterior para que no quede apuntando a una vista que desaparece.
            this.driverInstance?.destroy();
            this.driverInstance = this.createDriver();
        }
        if (routeChanged) {
            await this.router.navigateByUrl(step.route!);
            if (token !== this.token) return;
        }

        let element: Element | null = null;
        if (step.element) {
            element = await this.waitForVisible(step.element, DEFAULT_WAIT_MS);
            if (token !== this.token) return;

            if (!element) {
                if (step.optional) {
                    await this.show(index + direction, direction);
                } else {
                    await this.abort();
                }
                return;
            }
        }

        this.currentIndex = index;
        if (this.history[this.history.length - 1] !== index) {
            this.history.push(index);
        }

        this.render(step, element, index);

        if (step.advanceWhen) {
            const outcome = await step.advanceWhen(this.ctx, () => token !== this.token);
            if (token !== this.token) return;
            await this.applyOutcome(outcome);
        }
    }

    private async applyOutcome(outcome: string): Promise<void> {
        if (outcome === 'stay') return;
        if (outcome === 'next') {
            await this.show(this.currentIndex + 1);
            return;
        }
        const target = this.steps.findIndex(s => s.id === outcome);
        if (target >= 0) {
            // Al saltar hacia atrás se descarta el historial posterior al destino.
            this.history = this.history.filter(i => i < target);
            await this.show(target);
        }
    }

    private async handleNext(): Promise<void> {
        const step = this.steps[this.currentIndex];
        if (!step) return;
        const result = await step.onNext?.(this.ctx);
        if (result === 'stay') return;
        await this.show(this.currentIndex + 1);
    }

    private async handlePrevious(): Promise<void> {
        this.history.pop();
        const previous = this.history.pop();
        await this.show(previous ?? 0, -1);
    }

    private async abort(): Promise<void> {
        await this.finish('aborted');
    }

    private async finish(reason: 'completed' | 'closed' | 'aborted'): Promise<void> {
        const id = this.tutorialId;
        this.token++;
        this.pulsedElement?.classList.remove('tour-click-target');
        this.pulsedElement = null;
        this.driverInstance?.destroy();
        // Si queda un formulario de práctica abierto, se cierra antes de salir del modo demo
        // para que nunca pueda enviarse una solicitud real desde él.
        await this.dismissOpenModals();
        this.driverInstance = undefined;
        this.demo.deactivate();
        this.running = false;
        this.steps = [];
        this.history = [];
        this.currentIndex = -1;

        // Se vuelve al inicio para que todas las vistas recarguen datos reales.
        await this.router.navigateByUrl(HOME_ROUTE);

        if (reason === 'completed' && id) {
            this.celebrate();
            try {
                await this.progress.markCompleted(id);
                await this.toast.success('¡Tutorial completado! Puedes repetirlo cuando quieras desde Tutoriales.');
            } catch (error) {
                console.error('Error saving onboarding progress:', error);
                await this.toast.warning('Terminaste el tutorial, pero no pudimos guardar tu progreso.');
            }
        } else if (reason === 'closed') {
            await this.toast.info('Puedes retomar el tutorial cuando quieras desde Tutoriales.');
        } else if (reason === 'aborted') {
            await this.toast.warning('No pudimos continuar el tutorial. Inténtalo de nuevo desde Tutoriales.');
        }
    }

    // ------------------------------------------------------------- render

    private createDriver(): Driver {
        return driver({
            animate: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
            overlayColor: '#0b1220',
            overlayOpacity: 0.72,
            stagePadding: 10,
            stageRadius: 14,
            popoverOffset: 16,
            duration: 200,
            smoothScroll: true,
            allowClose: false,
            allowKeyboardControl: false
        });
    }

    private render(step: TourStep, element: Element | null, index: number): void {
        const total = this.steps.length;
        const buttons: Array<'next' | 'previous' | 'close'> = ['close'];
        // No se puede volver a un paso que el usuario completó con un clic: ya no tendría cómo repetirlo.
        const previousIndex = this.history[this.history.length - 2];
        const previousIsGate = previousIndex !== undefined && !!this.steps[previousIndex].gate;
        if (!step.noBack && !previousIsGate && this.history.length > 1) buttons.unshift('previous');
        if (!step.autoAdvance) buttons.unshift('next');

        const popoverClass = ['strategee-tour', step.interactive ? 'tour-floating' : '', step.element ? '' : 'tour-centered']
            .filter(Boolean)
            .join(' ');

        this.pulsedElement?.classList.remove('tour-click-target');
        this.pulsedElement = step.gate ? element : null;
        this.pulsedElement?.classList.add('tour-click-target');

        this.driverInstance!.highlight({
            element: element ?? undefined,
            allowPageInteraction: !!step.interactive,
            // Los pasos informativos no dejan pulsar lo resaltado; solo los pasos de acción lo permiten.
            disableActiveInteraction: !step.gate && !step.interactive && !step.autoAdvance,
            popover: {
                title: step.title,
                description: step.description,
                side: step.side ?? 'bottom',
                align: step.align ?? 'center',
                showButtons: buttons,
                showProgress: true,
                progressText: `Paso ${index + 1} de ${total}`,
                nextBtnText: step.nextLabel ?? 'Siguiente',
                doneBtnText: step.nextLabel ?? 'Siguiente',
                prevBtnText: 'Atrás',
                closeBtnLabel: 'Salir del tutorial',
                popoverClass,
                onPopoverRender: (popover) => this.decoratePopover(popover, step, index, total),
                onNextClick: () => { void this.handleNext(); },
                onPrevClick: () => { void this.handlePrevious(); },
                onCloseClick: () => { void this.finish('closed'); }
            }
        });
    }

    /** Agrega el ícono de cabecera y la barra de progreso a la tarjeta de driver.js. */
    private decoratePopover(popover: PopoverDOM, step: TourStep, index: number, total: number): void {
        if (step.icon) {
            const badge = document.createElement('div');
            badge.className = 'tour-icon-badge';
            badge.innerHTML = `<ion-icon name="${step.icon}"></ion-icon>`;
            popover.wrapper.prepend(badge);
        }

        const bar = document.createElement('div');
        bar.className = 'tour-progress';
        const fill = document.createElement('span');
        fill.style.width = `${Math.round(((index + 1) / total) * 100)}%`;
        bar.appendChild(fill);
        popover.footer.before(bar);
    }

    private async dismissOpenModals(): Promise<void> {
        const popover = await this.popoverCtrl.getTop();
        if (popover) await popover.dismiss();
        let top = await this.modalCtrl.getTop();
        while (top) {
            await top.dismiss();
            top = await this.modalCtrl.getTop();
        }
    }

    private celebrate(): void {
        const defaults = { zIndex: 30000, disableForReducedMotion: true, colors: ['#3b82f6', '#22d3ee', '#10b981', '#f59e0b', '#ffffff'] };
        confetti({ ...defaults, particleCount: 90, spread: 70, origin: { y: 0.65 } });
        setTimeout(() => confetti({ ...defaults, particleCount: 60, angle: 60, spread: 60, origin: { x: 0, y: 0.7 } }), 250);
        setTimeout(() => confetti({ ...defaults, particleCount: 60, angle: 120, spread: 60, origin: { x: 1, y: 0.7 } }), 400);
    }

    // ------------------------------------------------------------ helpers

    private findVisible(selector: string): Element | null {
        for (const node of Array.from(document.querySelectorAll(selector))) {
            const rect = node.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0 && getComputedStyle(node).visibility !== 'hidden') {
                return node;
            }
        }
        return null;
    }

    /** Espera a que el elemento exista y su posición se estabilice (termine animaciones de página o modal). */
    private async waitForVisible(selector: string, timeoutMs = DEFAULT_WAIT_MS): Promise<Element | null> {
        const deadline = Date.now() + timeoutMs;
        let lastKey = '';
        let stableTicks = 0;

        while (Date.now() < deadline) {
            const el = this.findVisible(selector);
            if (el) {
                const r = el.getBoundingClientRect();
                const key = `${Math.round(r.x)}|${Math.round(r.y)}|${Math.round(r.width)}|${Math.round(r.height)}`;
                stableTicks = key === lastKey ? stableTicks + 1 : 0;
                lastKey = key;
                if (stableTicks >= STABLE_FRAMES) return el;
            } else {
                lastKey = '';
                stableTicks = 0;
            }
            await this.nextFrame();
        }
        return null;
    }

    private async waitUntil(
        condition: () => boolean,
        cancelled: () => boolean,
        timeoutMs = DEFAULT_WAIT_MS
    ): Promise<boolean> {
        const deadline = Date.now() + timeoutMs;
        while (Date.now() < deadline) {
            if (cancelled()) return false;
            if (condition()) return true;
            await this.sleep(POLL_MS);
        }
        return false;
    }

    /** Un frame de animación (~16 ms): detecta el fin de una transición casi al instante. */
    private nextFrame(): Promise<void> {
        return new Promise(resolve => requestAnimationFrame(() => resolve()));
    }

    private sleep(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}
