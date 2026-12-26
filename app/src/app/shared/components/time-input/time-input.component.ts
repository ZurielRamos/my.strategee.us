import { Component, Input, forwardRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ControlValueAccessor, NG_VALUE_ACCESSOR, ReactiveFormsModule } from '@angular/forms';
import {
    IonItem, IonLabel, IonInput, IonIcon, isPlatform
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { timeOutline } from 'ionicons/icons';
import { TimePickerComponent } from '../time-picker/time-picker.component';
import { parseTimeText, maskTimeText, isTimeInRange, WORK_HOURS } from '../time-picker/parse-time';

@Component({
    selector: 'app-time-input',
    templateUrl: './time-input.component.html',
    styleUrls: ['./time-input.component.scss'],
    standalone: true,
    imports: [
        CommonModule,
        ReactiveFormsModule,
        IonItem,
        IonLabel,
        IonInput,
        IonIcon,
        TimePickerComponent
    ],
    providers: [
        {
            provide: NG_VALUE_ACCESSOR,
            useExisting: forwardRef(() => TimeInputComponent),
            multi: true
        }
    ]
})
export class TimeInputComponent implements ControlValueAccessor {
    @Input() label = 'Hora';
    @Input() placeholder = 'HH:MM';
    @Input() required = false;
    @Input() helperText?: string;
    /** Hora mínima y máxima permitidas (HH:MM). */
    @Input() minTime: string = WORK_HOURS.min;
    @Input() maxTime: string = WORK_HOURS.max;

    showTimePicker = false;
    /** Valor del formulario, siempre HH:MM o vacío */
    value = '';
    /** Texto que se ve en el campo mientras el usuario escribe */
    text = '';
    /** Mensaje de error del texto escrito (hora incompleta o fuera del horario), vacío si está bien */
    invalidText = '';
    disabled = false;

    private onChange: (value: string) => void = () => {};
    private onTouched: () => void = () => {};

    constructor() {
        addIcons({ timeOutline });
    }

    writeValue(value: string): void {
        const parsed = parseTimeText(value);
        this.value = parsed && this.inRange(parsed) ? parsed : '';
        this.text = this.value;
        this.invalidText = '';
    }

    registerOnChange(fn: (value: string) => void): void {
        this.onChange = fn;
    }

    registerOnTouched(fn: () => void): void {
        this.onTouched = fn;
    }

    setDisabledState(isDisabled: boolean): void {
        this.disabled = isDisabled;
    }

    /** Igual que en app-time-picker: en escritorio el selector es un popover con campo para escribir. */
    readonly isDesktop = !isPlatform('mobile') && !isPlatform('capacitor');

    onFieldClick(event: Event) {
        if (this.disabled || this.showTimePicker) return;
        const onIcon = !!(event.target as HTMLElement | null)?.closest('.picker-icon');
        if (this.isDesktop || onIcon) this.openTimePicker();
    }

    openTimePicker() {
        if (this.disabled) return;
        this.showTimePicker = true;
        this.onTouched();
    }

    /** Mientras escribe: aplica la máscara HH:MM y el formulario recibe la hora solo cuando está completa. */
    onTextInput(event: CustomEvent) {
        const masked = maskTimeText(String((event.detail as { value?: string | null }).value ?? ''));
        this.text = masked;
        // ion-input no se repinta si el binding no cambia: se fuerza el valor enmascarado
        const input = event.target as HTMLIonInputElement | null;
        if (input && input.value !== masked) input.value = masked;
        this.invalidText = '';
        const parsed = masked.length === 5 ? parseTimeText(masked) : null;
        if (parsed && !this.inRange(parsed)) this.invalidText = this.rangeMessage;
        this.setValue(parsed && this.inRange(parsed) ? parsed : '');
    }

    /** Al salir del campo: completa la hora ("1" → 01:00, "08" → 08:00, "08:3" → 08:30) o la marca como incompleta. */
    onTextBlur() {
        this.onTouched();
        if (!this.text) {
            this.invalidText = '';
            this.setValue('');
            return;
        }
        const [h, m = ''] = this.text.split(':');
        const completed = parseTimeText(`${h.padStart(2, '0')}:${m ? m.padEnd(2, '0') : '00'}`);
        if (completed) this.text = completed;
        this.invalidText = !completed
            ? 'Hora incompleta. Escribe la hora en formato HH:MM, por ejemplo 08:30.'
            : this.inRange(completed) ? '' : this.rangeMessage;
        this.setValue(completed && !this.invalidText ? completed : '');
    }

    onTimeSelected(time: string) {
        // Extraer solo HH:MM del formato ISO si viene en ese formato
        const timeString = time.includes('T') ? time.split('T')[1]?.substring(0, 5) || time : time;
        this.text = timeString;
        this.invalidText = '';
        this.setValue(timeString);
        this.showTimePicker = false;
    }

    get rangeMessage(): string {
        return `La hora debe estar entre ${this.minTime} y ${this.maxTime}.`;
    }

    private inRange(time: string): boolean {
        return isTimeInRange(time, this.minTime, this.maxTime);
    }

    private setValue(value: string) {
        if (value === this.value) return;
        this.value = value;
        this.onChange(value);
    }

    onDismissed() {
        this.showTimePicker = false;
    }
}
