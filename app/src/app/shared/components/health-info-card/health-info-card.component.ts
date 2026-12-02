import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonCard, IonCardContent, IonCardHeader, IonCardTitle, IonIcon, IonSpinner } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { medkitOutline } from 'ionicons/icons';
import { EmployeeHealth } from '../../models/employee-health.model';

/** Tarjeta de solo lectura con la información de salud del empleado. */
@Component({
    selector: 'app-health-info-card',
    templateUrl: './health-info-card.component.html',
    styleUrls: ['./health-info-card.component.scss'],
    standalone: true,
    imports: [CommonModule, IonCard, IonCardHeader, IonCardTitle, IonCardContent, IonIcon, IonSpinner],
})
export class HealthInfoCardComponent {
    @Input() health: EmployeeHealth | null = null;
    @Input() loading = false;
    /** Texto cuando no hay información registrada. */
    @Input() emptyText = 'Sin información de salud registrada';

    constructor() {
        addIcons({ medkitOutline });
    }

    get bloodTypeLabel(): string {
        return this.health?.bloodType === 'NO_SABE' ? 'No lo sé' : (this.health?.bloodType ?? '');
    }
}
