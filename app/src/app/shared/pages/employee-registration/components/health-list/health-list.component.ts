import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { IonButton, IonIcon } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { addOutline, trashOutline } from 'ionicons/icons';
import { TextInputComponent } from '../../../../components/text-input/text-input.component';
import { ErrorMessages } from '../../../../helpers/field-validation';

/**
 * Lista editable de elementos de salud (alergias, condiciones, medicamentos).
 * Siempre hay al menos un elemento: si no hay nada que reportar, se escribe "Ninguna".
 */
@Component({
    selector: 'app-health-list',
    templateUrl: './health-list.component.html',
    styleUrls: ['./health-list.component.scss'],
    standalone: true,
    imports: [CommonModule, ReactiveFormsModule, IonButton, IonIcon, TextInputComponent],
})
export class HealthListComponent {
    @Input({ required: true }) array!: FormArray;
    @Input() title = '';
    @Input() hint = '';
    /** Nombre de cada elemento, ej. "Alergia" → "Alergia 1". */
    @Input() itemLabel = 'Elemento';
    @Input() namePlaceholder = '';
    @Input() nameHelper = '';
    /** Etiqueta del detalle opcional (reacción, dosis). Vacío = sin detalle. */
    @Input() detailLabel = '';
    @Input() detailPlaceholder = '';
    @Input() nameErrors?: ErrorMessages;
    @Input() maxItems = 10;

    constructor(private fb: FormBuilder) {
        addIcons({ addOutline, trashOutline });
    }

    static newItem(fb: FormBuilder): FormGroup {
        return fb.group({
            name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150)]],
            detail: ['', [Validators.maxLength(150)]],
        });
    }

    group(i: number): FormGroup {
        return this.array.at(i) as FormGroup;
    }

    add() {
        if (this.array.length < this.maxItems) this.array.push(HealthListComponent.newItem(this.fb));
    }

    remove(i: number) {
        if (this.array.length > 1) this.array.removeAt(i);
    }
}
