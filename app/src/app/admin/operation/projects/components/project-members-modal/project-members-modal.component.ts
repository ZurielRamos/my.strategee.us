import { Component, Input, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonCheckbox, IonSpinner, ModalController } from '@ionic/angular/standalone';
import { BaseModalComponent } from '../../../../../shared/components/base-modal/base-modal.component';
import { ToastService } from '../../../../../shared/services/toast.service';
import { ProjectMemberCandidate } from '../../models/project.model';
import { ProjectsService } from '../../services/projects.service';

/** Elige colaboradores de la empresa o externos del cliente para darles acceso a las actas del proyecto. */
@Component({
    selector: 'app-project-members-modal',
    templateUrl: './project-members-modal.component.html',
    styleUrls: ['./project-members-modal.component.scss'],
    standalone: true,
    providers: [ModalController],
    imports: [CommonModule, FormsModule, IonCheckbox, IonSpinner, BaseModalComponent]
})
export class ProjectMembersModalComponent implements OnInit {
    @Input() projectId!: string;
    @Input() projectName = '';

    candidates: ProjectMemberCandidate[] = [];
    selected = new Set<number>();
    search = '';
    isLoading = true;
    isSubmitting = false;

    constructor(
        private modalCtrl: ModalController,
        private projectsService: ProjectsService,
        private toastService: ToastService
    ) { }

    ngOnInit() {
        this.projectsService.getCandidates(this.projectId).subscribe({
            next: (candidates) => {
                this.candidates = candidates;
                this.isLoading = false;
            },
            error: async (error) => {
                this.isLoading = false;
                await this.toastService.error(error?.error?.message || 'No se pudieron cargar los usuarios');
            }
        });
    }

    get filtered(): ProjectMemberCandidate[] {
        const term = this.search.trim().toLowerCase();
        return term ? this.candidates.filter(c => `${c.name} ${c.email}`.toLowerCase().includes(term)) : this.candidates;
    }

    get collaborators(): ProjectMemberCandidate[] {
        return this.filtered.filter(c => c.type === 'collaborator');
    }

    get externals(): ProjectMemberCandidate[] {
        return this.filtered.filter(c => c.type === 'external');
    }

    toggle(candidate: ProjectMemberCandidate) {
        if (this.selected.has(candidate.recapUserId)) this.selected.delete(candidate.recapUserId);
        else this.selected.add(candidate.recapUserId);
    }

    onDismiss() {
        this.modalCtrl.dismiss();
    }

    onConfirm() {
        if (this.selected.size === 0 || this.isSubmitting) return;
        this.isSubmitting = true;
        this.projectsService.addMembers(this.projectId, [...this.selected]).subscribe({
            next: async (members) => {
                await this.toastService.success(members.length === 1 ? 'Miembro agregado correctamente' : `${members.length} miembros agregados correctamente`);
                this.modalCtrl.dismiss(members, 'save');
            },
            error: async (error) => {
                const message = error?.error?.message;
                await this.toastService.error(Array.isArray(message) ? message.join(' ') : message || 'No se pudieron agregar los miembros');
                this.isSubmitting = false;
            }
        });
    }
}
