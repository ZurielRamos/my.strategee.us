import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonCard, IonCardContent } from '@ionic/angular/standalone';
import { Project } from '../../models/project.model';

@Component({
    selector: 'app-project-card',
    templateUrl: './project-card.component.html',
    styleUrls: ['../../../clients/components/client-card/client-card.component.scss', './project-card.component.scss'],
    standalone: true,
    imports: [CommonModule, IonCard, IonCardContent]
})
export class ProjectCardComponent {
    @Input() project!: Project;
    @Output() cardClick = new EventEmitter<Project>();

    get initial(): string {
        return (this.project.name.trim().charAt(0) || '?').toUpperCase();
    }
}
