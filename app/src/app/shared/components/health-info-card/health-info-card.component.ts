import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonButton, IonCard, IonCardContent, IonCardHeader, IonCardTitle, IonIcon, IonSpinner } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { createOutline, medkitOutline } from 'ionicons/icons';
import { EmployeeHealth } from '../../models/employee-health.model';

/** Tarjeta con la información de salud del empleado. */
@Component({
    selector: 'app-health-info-card',
    templateUrl: './health-info-card.component.html',
    styleUrls: ['./health-info-card.component.scss'],
    standalone: true,
    imports: [CommonModule, IonButton, IonCard, IonCardHeader, IonCardTitle, IonCardContent, IonIcon, IonSpinner],
})
export class HealthInfoCardComponent {
    @Input() health: EmployeeHealth | null = null;
    @Input() loading = false;
    /** Texto cuando no hay información registrada. */
    @Input() emptyText = 'Sin información de salud registrada';

    /** Muestra el botón de editar. */
    @Input() editable = false;
    @Output() edit = new EventEmitter<void>();

    constructor() {
        addIcons({ medkitOutline, createOutline });
    }

    get bloodTypeLabel(): string {
        return this.health?.bloodType === 'NO_SABE' ? 'No lo sé' : (this.health?.bloodType ?? '');
    }
}
