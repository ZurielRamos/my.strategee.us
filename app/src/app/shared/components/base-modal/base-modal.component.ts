import { Component, ContentChild, ElementRef, EventEmitter, HostBinding, Input, Output } from '@angular/core';
import { FormGroupDirective } from '@angular/forms';
import { CommonModule } from '@angular/common';
import {
    IonHeader,
    IonToolbar,
    IonButtons,
    IonButton,
    IonIcon,
    IonContent,
    IonFooter,
    ModalController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { closeOutline } from 'ionicons/icons';
import { ToastService } from '../../services/toast.service';

/** Campos de formulario reactivo que Angular marca con ng-invalid */
const INVALID_FIELD_SELECTOR = '[formcontrolname].ng-invalid, [formgroupname].ng-invalid, [formarrayname].ng-invalid';
/** Cuánto dura el resaltado del campo al que se lleva al usuario */
export const FIELD_ATTENTION_MS = 1600;

@Component({
    selector: 'app-base-modal',
    templateUrl: './base-modal.component.html',
    styleUrls: ['./base-modal.component.scss'],
    standalone: true,
    providers: [ModalController],
    imports: [
        CommonModule,
        IonHeader,
        IonToolbar,
        IonButtons,
        IonButton,
        IonIcon,
        IonContent,
        IonFooter
    ]
})
export class BaseModalComponent {
    @Input() title = '';
    @Input() subtitle = '';
    @Input() showFooter = true;
    @Input() cancelText = 'Cancelar';
    @Input() confirmText = 'Confirmar';
    @Input() confirmDisabled = false;
    @Input() loading = false;

    @Output() modalDismiss = new EventEmitter<void>();
    @Output() modalConfirm = new EventEmitter<void>();

    /** Formulario reactivo del contenido del modal, si lo hay */
    @ContentChild(FormGroupDirective, { descendants: true }) formDirective?: FormGroupDirective;

    /** Se intentó enviar con campos faltantes: desde ahí se marcan en rojo hasta que se completen */
    @HostBinding('class.submit-attempted') submitAttempted = false;

    constructor(
        private modalController: ModalController,
        private elementRef: ElementRef<HTMLElement>,
        private toastService: ToastService,
    ) {
        addIcons({ closeOutline });
    }

    /** El formulario del modal tiene campos sin completar o inválidos */
    get formIncomplete(): boolean {
        return !!this.formDirective?.form?.invalid;
    }

    /**
     * Si el botón está bloqueado solo porque faltan campos, queda activo: al pulsarlo se lleva al usuario al
     * primer campo que falta. Así no hace falta adivinar que hay que bajar en el modal. Por cualquier otro
     * motivo (enviando, saldo insuficiente…) sigue deshabilitado.
     */
    get buttonDisabled(): boolean {
        return this.loading || (this.confirmDisabled && !this.formIncomplete);
    }

    dismiss() {
        this.modalDismiss.emit();
        this.modalController.dismiss({ confirmed: false });
    }

    confirm() {
        if (this.loading) return;
        if (this.confirmDisabled) {
            if (this.formIncomplete) this.revealMissingFields();
            return;
        }
        this.modalConfirm.emit();
    }

    /** Marca en rojo los campos que faltan, lleva al primero (visible) y lo resalta un momento. */
    revealMissingFields(): void {
        this.submitAttempted = true;
        this.formDirective?.form.markAllAsTouched();
        // Tras el siguiente pintado, para que Angular ya haya aplicado las clases de validación
        setTimeout(() => {
            const fields = Array.from(this.elementRef.nativeElement.querySelectorAll<HTMLElement>(INVALID_FIELD_SELECTOR))
                .filter((field) => field.getClientRects().length > 0);
            const first = fields[0];
            if (!first) return;
            first.scrollIntoView({ behavior: 'smooth', block: 'center' });
            this.focusField(first);
            first.classList.add('field-attention');
            setTimeout(() => first.classList.remove('field-attention'), FIELD_ATTENTION_MS);
        });
        void this.toastService.warning(
            this.countMissing() === 1 ? 'Completa el campo marcado en rojo' : 'Completa los campos marcados en rojo',
        );
    }

    /** Enfoca el campo: nativo directamente, o con setFocus() si es un ion-input/ion-textarea de Ionic. */
    private focusField(field: HTMLElement): void {
        if (field.matches('input, textarea, select')) {
            field.focus({ preventScroll: true });
            return;
        }
        const ionicField = field.matches('ion-input, ion-textarea')
            ? field
            : field.querySelector<HTMLElement>('ion-input, ion-textarea');
        const setFocus = (ionicField as unknown as { setFocus?: () => Promise<void> } | null)?.setFocus;
        if (ionicField && setFocus) {
            void setFocus.call(ionicField);
            return;
        }
        field.querySelector<HTMLElement>('input:not([type="hidden"]), textarea, select')?.focus({ preventScroll: true });
    }

    private countMissing(): number {
        return this.elementRef.nativeElement.querySelectorAll(INVALID_FIELD_SELECTOR).length || 1;
    }
}
