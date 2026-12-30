import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import {
    IonSplitPane, IonMenu, IonContent, IonList, IonMenuToggle,
    IonItem, IonIcon, IonLabel, IonRouterOutlet, IonBadge, IonFooter
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
    gridOutline, gridSharp,
    cubeOutline, cubeSharp,
    settingsOutline, settingsSharp,
    documentTextOutline, documentTextSharp,
    keyOutline, keySharp,
    schoolOutline, schoolSharp,
    calendarOutline, calendarSharp,
    clipboardOutline, clipboardSharp,
    checkboxOutline, checkboxSharp,
    checkmarkDoneOutline, checkmarkDoneSharp
} from 'ionicons/icons';
import { ManagedAreasService } from '../services/managed-areas.service';
import { environment } from '../../../environments/environment';
import { UserProfileComponent } from '../../shared/components/user-profile/user-profile.component';

/** Opción del menú lateral */
export interface MenuPage {
    title: string;
    url: string;
    icon: string;
    badge?: string;
}

@Component({
    selector: 'app-employee-layout',
    templateUrl: './employee-layout.component.html',
    styleUrls: ['./employee-layout.component.scss'],
    standalone: true,
    imports: [
        CommonModule, RouterLink, RouterLinkActive, IonSplitPane, IonMenu,
        IonContent, IonList, IonMenuToggle, IonItem, IonIcon, IonLabel, 
        IonRouterOutlet, IonBadge, IonFooter, UserProfileComponent
    ]
})
export class EmployeeLayoutComponent {
    // Opciones ocultas en producción mientras no estén habilitadas
    private readonly hiddenInProd = ['/employee/calendar', '/employee/minutes'];

    public appPages: MenuPage[] = [
        { title: 'Dashboard', url: '/employee/dashboard', icon: 'grid' },
        { title: 'Mis Solicitudes', url: '/employee/requests', icon: 'document-text' },
        { title: 'Calendario', url: '/employee/calendar', icon: 'calendar' },
        { title: 'Actas', url: '/employee/minutes', icon: 'clipboard' },
        { title: 'Tareas', url: '/employee/tasks', icon: 'checkbox' },
        { title: 'Capacitaciones', url: '/employee/trainings', icon: 'school' },
        { title: 'Password Vault', url: '/employee/password-vault', icon: 'key' },
        { title: 'Ajustes', url: '/employee/settings', icon: 'settings' }
    ].filter(p => !environment.production || !this.hiddenInProd.includes(p.url));

    /** Encargado de al menos un área: ve "Gestionar Solicitudes" */
    isAreaManager = false;

    private readonly managerPage: MenuPage = { title: 'Gestionar Solicitudes', url: '/employee/manage-requests', icon: 'checkmark-done' };

    /** Opciones del menú: "Gestionar Solicitudes" aparece justo después de "Mis Solicitudes" solo a los encargados */
    get visiblePages(): MenuPage[] {
        if (!this.isAreaManager) return this.appPages;
        const index = this.appPages.findIndex(p => p.url === '/employee/requests');
        return [...this.appPages.slice(0, index + 1), this.managerPage, ...this.appPages.slice(index + 1)];
    }

    constructor(managedAreas: ManagedAreasService) {
        managedAreas.getMine().subscribe({
            next: areas => this.isAreaManager = areas.length > 0,
            error: () => this.isAreaManager = false
        });
        addIcons({
            checkmarkDoneOutline, checkmarkDoneSharp,
            gridOutline, gridSharp,
            cubeOutline, cubeSharp,
            settingsOutline, settingsSharp,
            documentTextOutline, documentTextSharp,
            keyOutline, keySharp,
            schoolOutline, schoolSharp,
            calendarOutline, calendarSharp,
            clipboardOutline, clipboardSharp,
            checkboxOutline, checkboxSharp
        });
    }
}
