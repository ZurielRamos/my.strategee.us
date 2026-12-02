import { Component, Injector, Input, forwardRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { ControlResolver, ErrorMessages, getErrorMessage } from '../../helpers/field-validation';

const MONTHS = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

/**
 * Selector de fecha simple con tres listas: día, mes y año.
 * Entrega el valor como string `YYYY-MM-DD` (o '' si la fecha está incompleta).
 *
 * @example
 * <app-simple-date-input formControlName="birthDate" label="Fecha de nacimiento"
 *   [minYear]="1940" [maxYear]="2010" [required]="true"></app-simple-date-input>
 */
@Component({
    selector: 'app-simple-date-input',
    templateUrl: './simple-date-input.component.html',
    styleUrls: ['./simple-date-input.component.scss'],
    standalone: true,
    imports: [CommonModule],
    providers: [
        {
            provide: NG_VALUE_ACCESSOR,
            useExisting: forwardRef(() => SimpleDateInputComponent),
            multi: true,
        },
    ],
})
export class SimpleDateInputComponent implements ControlValueAccessor {
    @Input() label = 'Fecha';
    @Input() required = false;
    /** Año más antiguo disponible. */
    @Input() minYear = new Date().getFullYear() - 100;
    /** Año más reciente disponible. */
    @Input() maxYear = new Date().getFullYear();

    /** Texto de ayuda bajo el campo (se oculta mientras se muestra un error). */
    @Input() helperText?: string;
    /** Muestra el error (campo y mensaje en rojo) cuando el campo es inválido y el usuario salió de él. */
    @Input() showErrors = false;
    /** Mensajes personalizados por tipo de error. */
    @Input() errorMessages?: ErrorMessages;

    readonly months = MONTHS.map((name, i) => ({ value: i + 1, name }));

    day: number | null = null;
    month: number | null = null;
    year: number | null = null;
    disabled = false;

    private onChange: (v: string) => void = () => {};
    private onTouched: () => void = () => {};

    private resolver: ControlResolver;

    constructor(injector: Injector) {
        this.resolver = new ControlResolver(injector);
    }

    get errorText(): string | null {
        const control = this.resolver.control;
        if (!this.showErrors || !control || !control.invalid || !control.touched || !control.dirty) return null;
        if (control.errors?.['required'] && !this.errorMessages?.['required']) {
            const missing = [!this.day && 'el día', !this.month && 'el mes', !this.year && 'el año'].filter(Boolean) as string[];
            const list = missing.length === 3 ? 'el día, el mes y el año' : missing.join(' y ');
            return `Falta seleccionar ${list} de "${this.label}".`;
        }
        return getErrorMessage(control.errors, this.label, this.errorMessages);
    }

    /** Se marca como "tocado" solo cuando el foco sale de las tres listas (no al pasar de una a otra). */
    onFocusOut(event: FocusEvent, container: HTMLElement): void {
        if (!container.contains(event.relatedTarget as Node | null)) this.onTouched();
    }

    get years(): number[] {
        const list: number[] = [];
        for (let y = this.maxYear; y >= this.minYear; y--) list.push(y);
        return list;
    }

    get days(): number[] {
        const total = this.daysInMonth();
        return Array.from({ length: total }, (_, i) => i + 1);
    }

    private daysInMonth(): number {
        if (!this.month) return 31;
        // Si no hay año, se asume bisiesto para permitir el 29 de febrero.
        return new Date(this.year ?? 2000, this.month, 0).getDate();
    }

    writeValue(value: string | null): void {
        const match = typeof value === 'string' ? value.match(/^(\d{4})-(\d{2})-(\d{2})/) : null;
        if (match) {
            this.year = +match[1];
            this.month = +match[2];
            this.day = +match[3];
        } else {
            this.year = this.month = this.day = null;
        }
    }

    registerOnChange(fn: (v: string) => void): void { this.onChange = fn; }
    registerOnTouched(fn: () => void): void { this.onTouched = fn; }
    setDisabledState(isDisabled: boolean): void { this.disabled = isDisabled; }

    onSelect(part: 'day' | 'month' | 'year', event: Event): void {
        const raw = (event.target as HTMLSelectElement).value;
        this[part] = raw ? +raw : null;
        // Ajustar el día si el mes o año elegidos lo dejan inválido (ej. 31 de abril).
        if (this.day && this.day > this.daysInMonth()) this.day = null;
        this.onChange(this.buildValue());
    }

    private buildValue(): string {
        if (!this.day || !this.month || !this.year) return '';
        const mm = String(this.month).padStart(2, '0');
        const dd = String(this.day).padStart(2, '0');
        return `${this.year}-${mm}-${dd}`;
    }
}
