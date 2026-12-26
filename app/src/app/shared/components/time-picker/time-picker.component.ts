import { Component, Input, Output, EventEmitter, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonModal, IonDatetime, IonPopover, isPlatform } from '@ionic/angular/standalone';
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
    @Output() timeSelected = new EventEmitter<string>();
    @Output() dismissed = new EventEmitter<void>();

    readonly isDesktop = !isPlatform('mobile') && !isPlatform('capacitor');
    readonly hours = Array.from({ length: 24 }, (_, i) => this.pad(i));
    readonly minutes = Array.from({ length: 12 }, (_, i) => this.pad(i * 5));
    selectedHour = '08';
    selectedMinute = '00';

    constructor(private host: ElementRef<HTMLElement>) {}

    /** Ionic posiciona el popover usando event.target como referencia */
    get anchorEvent(): any {
        return { target: this.anchor ?? this.host.nativeElement.parentElement };
    }

    onTimeChange(event: any) {
        const time = event.detail.value;
        if (time) {
            const timeString = time.split('T')[1]?.substring(0, 5) || time;
            this.timeSelected.emit(timeString);
        }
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
    }

    onDidPresent(popover: HTMLElement) {
        popover.querySelectorAll('.time-option.selected').forEach(el =>
            (el as HTMLElement).scrollIntoView({ block: 'center' })
        );
    }

    /** Incluye el minuto actual aunque no sea múltiplo de 5 */
    get minuteOptions(): string[] {
        return this.minutes.includes(this.selectedMinute)
            ? this.minutes
            : [...this.minutes, this.selectedMinute].sort();
    }

    confirmDesktop() {
        this.timeSelected.emit(`${this.selectedHour}:${this.selectedMinute}`);
    }

    private pad(n: number): string {
        return String(n).padStart(2, '0');
    }
}
