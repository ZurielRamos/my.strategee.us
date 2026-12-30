import { Component, Input, Output, EventEmitter, forwardRef, OnInit, OnChanges, OnDestroy, SimpleChanges, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ControlValueAccessor, NG_VALUE_ACCESSOR, ReactiveFormsModule } from '@angular/forms';
import {
    IonItem, IonLabel, IonInput, IonIcon
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { calendarOutline } from 'ionicons/icons';
import { toDateOnlyString } from '../../helpers/date.helper';
import { AdvancedDatepickerComponent, DatePickerConfig } from '../advanced-datepicker/advanced-datepicker.component';

export type DateInputMode = 'single' | 'range';

export interface DateValue {
    startDate: string | null;
    endDate?: string | null;
}

@Component({
    selector: 'app-date-input',
    templateUrl: './date-input.component.html',
    styleUrls: ['./date-input.component.scss'],
    standalone: true,
    imports: [
        CommonModule,
        ReactiveFormsModule,
        IonItem,
        IonLabel,
        IonInput,
        IonIcon,
        AdvancedDatepickerComponent
    ],
    providers: [
        {
            provide: NG_VALUE_ACCESSOR,
            useExisting: forwardRef(() => DateInputComponent),
            multi: true
        }
    ]
})
export class DateInputComponent implements ControlValueAccessor, OnInit, OnChanges, OnDestroy {
    @Input() label = 'Fecha';
    @Input() placeholder = 'Selecciona una fecha';
    @Input() mode: DateInputMode = 'single';
    @Input() required = false;
    @Input() minDate?: Date;
    @Input() maxDate?: Date;
    @Input() disabledDaysOfWeek?: number[];
    @Input() customValidator?: (date: Date, currentSelection?: { start: Date | null; end: Date | null }) => boolean;
    
    @Output() dateChange = new EventEmitter<DateValue>();

    showDatePicker = false;

    private pickerLayerEl?: HTMLElement;

    /**
     * El calendario usa position: fixed. Dentro de un ion-modal, el modal (con transform) pasa a ser su
     * contenedor y el ion-content lo recorta y lo deja debajo del header/footer. Por eso se mueve a <body>,
     * por encima de los overlays de Ionic (z-index 20000+).
     */
    @ViewChild('pickerLayer')
    set pickerLayer(ref: ElementRef<HTMLElement> | undefined) {
        this.pickerLayerEl = ref?.nativeElement;
        if (this.pickerLayerEl && this.pickerLayerEl.parentElement !== document.body) {
            document.body.appendChild(this.pickerLayerEl);
        }
    }
    datePickerConfig!: DatePickerConfig;
    displayValue = '';
    
    private _value: DateValue = { startDate: null, endDate: null };
    private onChange: (value: DateValue) => void = () => {};
    private onTouched: () => void = () => {};
    
    disabled = false;

    constructor() {
        addIcons({ calendarOutline });
        // Inicializar config con valores por defecto
        this.datePickerConfig = {
            mode: 'single',
            locale: 'es-ES'
        };
    }

    ngOnInit() {
        this.initializeDatePickerConfig();
    }

    ngOnChanges(changes: SimpleChanges) {
        // Reinicializar config cuando cambien los inputs
        if (changes['minDate'] || changes['maxDate'] || changes['disabledDaysOfWeek'] || 
            changes['customValidator'] || changes['mode']) {
            this.initializeDatePickerConfig();
        }
    }

    private initializeDatePickerConfig() {
        
        this.datePickerConfig = {
            minDate: this.minDate,
            maxDate: this.maxDate,
            disabledDaysOfWeek: this.disabledDaysOfWeek,
            mode: this.mode,
            locale: 'es-ES',
            customValidator: this.customValidator
        };
        
    }

    writeValue(value: any): void {
        
        // Manejar diferentes tipos de valores
        if (!value) {
            this._value = { startDate: null, endDate: null };
            this.displayValue = '';
        } else if (typeof value === 'string') {
            // Si es un string (formato YYYY-MM-DD o ISO), convertirlo a DateValue
            this._value = {
                startDate: value.includes('T') ? value : new Date(value + 'T00:00:00').toISOString()
            };
            this.updateDisplayValue();
        } else if (value.startDate) {
            // Si ya es un DateValue
            this._value = value;
            this.updateDisplayValue();
        }
        
    }

    registerOnChange(fn: (value: DateValue) => void): void {
        this.onChange = fn;
    }

    ngOnDestroy(): void {
        // Si el componente se destruye con el calendario abierto (p. ej. al cerrar el modal), no dejarlo en <body>
        this.pickerLayerEl?.remove();
    }

    registerOnTouched(fn: () => void): void {
        this.onTouched = fn;
    }

    setDisabledState(isDisabled: boolean): void {
        this.disabled = isDisabled;
    }

    toggleDatePicker() {
        if (!this.disabled) {
            this.showDatePicker = !this.showDatePicker;
            if (this.showDatePicker) {
                this.onTouched();
            }
        }
    }

    onDateSelected(date: Date | { start: Date; end: Date }) {
        
        if (this.mode === 'single' && date instanceof Date) {
            this._value = {
                startDate: date.toISOString()
            };
            
            // Para compatibilidad con formularios que esperan string. Fecha local: toISOString() la correría
            // un día en zonas al este de UTC.
            const dateString = toDateOnlyString(date);
            this.onChange(dateString as any);
            
        } else if (this.mode === 'range' && !(date instanceof Date)) {
            this._value = {
                startDate: date.start.toISOString(),
                endDate: date.end.toISOString()
            };
            
            // Para modo range, emitir el objeto completo
            this.onChange(this._value);
        }

        this.updateDisplayValue();
        this.dateChange.emit(this._value);
        this.showDatePicker = false;
    }

    private updateDisplayValue() {
        if (!this._value.startDate) {
            this.displayValue = '';
            return;
        }

        const startDate = new Date(this._value.startDate);
        const formattedStart = this.formatDate(startDate);

        if (this.mode === 'single' || !this._value.endDate) {
            this.displayValue = formattedStart;
        } else {
            const endDate = new Date(this._value.endDate);
            const formattedEnd = this.formatDate(endDate);
            
            if (startDate.getTime() === endDate.getTime()) {
                this.displayValue = formattedStart;
            } else {
                this.displayValue = `${formattedStart} al ${formattedEnd}`;
            }
        }
    }

    private formatDate(date: Date): string {
        const day = String(date.getDate()).padStart(2, '0');
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const year = date.getFullYear();
        return `${day}/${month}/${year}`;
    }

    get value(): DateValue {
        return this._value;
    }
}
