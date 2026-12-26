import { Component, Input, Output, EventEmitter, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonModal, IonDatetime, IonPopover, isPlatform } from '@ionic/angular/standalone';
import { parseTimeText, maskTimeText, isTimeInRange, WORK_HOURS } from './parse-time';
@Component({
    selector: 'app-time-picker',
    templateUrl: './time-picker.component.html',
    styleUrls: ['./time-picker.component.scss'],
    standalone: true,
    imports: [CommonModule, IonModal, IonDatetime, IonPopover]
})
export class TimePickerComponent {
    @Input() isOpen = false;
    @Input() value: string | null = null;
    @Input() cancelText = 'Cancelar';
    @Input() doneText = 'Aceptar';
    /** Elemento al que se ancla el popover en desktop */
    @Input() anchor?: HTMLElement;
    /** Hora mínima y máxima permitidas (HH:MM). */
    @Input() minTime: string = WORK_HOURS.min;
    @Input() maxTime: string = WORK_HOURS.max;
    @Output() timeSelected = new EventEmitter<string>();
    @Output() dismissed = new EventEmitter<void>();

    readonly isDesktop = !isPlatform('mobile') && !isPlatform('capacitor');
    private readonly allHours = Array.from({ length: 24 }, (_, i) => this.pad(i));
    private readonly minutes = Array.from({ length: 12 }, (_, i) => this.pad(i * 5));
    selectedHour = '08';
    selectedMinute = '00';
    typedInvalid = false;
    /**
     * Texto del campo de la hora. Solo cambia al elegir en las columnas, para no pisar lo que el
     * usuario está escribiendo.
     */
    previewText = '08:00';

    constructor(private host: ElementRef<HTMLElement>) {}

    /** Ionic posiciona el popover usando event.target como referencia */
    get anchorEvent(): any {
        return { target: this.anchor ?? this.host.nativeElement.parentElement };
    }

    /** Horas que tienen al menos un minuto permitido. */
    get hours(): string[] {
        const minH = this.minTime.slice(0, 2);
        const maxH = this.maxTime.slice(0, 2);
        return this.allHours.filter(h => h >= minH && h <= maxH);
    }

    /** Horas permitidas para ion-datetime (móvil), ej. "7,8,...,16". */
    get hourValues(): string {
        return this.hours.map(Number).join(',');
    }

    isMinuteAllowed(m: string): boolean {
        return isTimeInRange(`${this.selectedHour}:${m}`, this.minTime, this.maxTime);
    }

    onTimeChange(event: any) {
        const time = event.detail.value;
        if (time) {
            const timeString = time.split('T')[1]?.substring(0, 5) || time;
            // En móvil la rueda no limita los minutos de la primera y la última hora: se ajusta al límite
            this.timeSelected.emit(this.clamp(timeString));
        }
    }

    private clamp(time: string): string {
        if (time < this.minTime) return this.minTime;
        if (time > this.maxTime) return this.maxTime;
        return time;
    }

    onDismiss() {
        this.dismissed.emit();
    }

    onPresent() {
        const match = /(\d{1,2}):(\d{2})/.exec(this.value || '');
        if (match) {
            this.selectedHour = this.pad(Math.min(+match[1], 23));
            const min = Math.min(+match[2], 59);
            this.selectedMinute = this.pad(min);
        }
        // Sin valor o fuera del horario: arranca en el límite más cercano
        [this.selectedHour, this.selectedMinute] = this.clamp(`${this.selectedHour}:${this.selectedMinute}`).split(':');
        this.typedInvalid = false;
        this.syncPreview();
    }

    selectHour(h: string) {
        this.selectedHour = h;
        // Si el minuto elegido no aplica en esta hora (p. ej. 07:30), se ajusta al límite
        [this.selectedHour, this.selectedMinute] = this.clamp(`${h}:${this.selectedMinute}`).split(':');
        this.syncPreview();
    }

    selectMinute(m: string) {
        if (!this.isMinuteAllowed(m)) return;
        this.selectedMinute = m;
        this.syncPreview();
    }

    private syncPreview() {
        this.previewText = `${this.selectedHour}:${this.selectedMinute}`;
    }

    onDidPresent(popover: HTMLElement) {
        popover.querySelectorAll('.time-option.selected').forEach(el =>
            (el as HTMLElement).scrollIntoView({ block: 'center' })
        );
        // Listo para escribir: el campo de la hora queda enfocado y seleccionado
        const input = popover.querySelector<HTMLInputElement>('.time-preview');
        input?.focus();
        input?.select();
    }

    /** Incluye el minuto actual aunque no sea múltiplo de 5 */
    get minuteOptions(): string[] {
        return this.minutes.includes(this.selectedMinute)
            ? this.minutes
            : [...this.minutes, this.selectedMinute].sort();
    }

    /** Escribir en la hora del pie mueve las columnas a la hora escrita. */
    onTypedInput(input: HTMLInputElement) {
        const masked = maskTimeText(input.value);
        if (input.value !== masked) input.value = masked;
        const parsed = masked.length === 5 ? parseTimeText(masked) : null;
        this.typedInvalid = !!parsed && !isTimeInRange(parsed, this.minTime, this.maxTime);
        if (parsed && !this.typedInvalid) {
            [this.selectedHour, this.selectedMinute] = parsed.split(':');
        }
    }

    onTypedBlur(input: HTMLInputElement) {
        this.typedInvalid = false;
        this.syncPreview();
        input.value = this.previewText;
    }

    onTypedEnter(input: HTMLInputElement) {
        const parsed = input.value.length === 5 ? parseTimeText(input.value) : null;
        if (parsed && isTimeInRange(parsed, this.minTime, this.maxTime)) {
            this.onTypedInput(input);
            this.confirmDesktop();
        } else {
            this.typedInvalid = true;
        }
    }

    confirmDesktop() {
        this.timeSelected.emit(`${this.selectedHour}:${this.selectedMinute}`);
    }

    private pad(n: number): string {
        return String(n).padStart(2, '0');
    }
}
