import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { AlertController, IonButton, IonContent, IonIcon, IonSpinner, ModalController } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { createOutline, peopleOutline, personAddOutline, trashOutline } from 'ionicons/icons';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header.component';
import { ToastService } from '../../../../shared/services/toast.service';
import { ProjectModalComponent } from '../components/project-modal/project-modal.component';
import { ProjectMembersModalComponent } from '../components/project-members-modal/project-members-modal.component';
import { MEMBER_TYPE_LABELS, Project, ProjectMember } from '../models/project.model';
import { ProjectsService } from '../services/projects.service';

@Component({
    selector: 'app-project-detail',
    templateUrl: './project-detail.page.html',
    styleUrls: ['../../clients/client-detail/client-detail.page.scss', './project-detail.page.scss'],
    standalone: true,
    providers: [ModalController, AlertController],
    imports: [CommonModule, RouterLink, IonContent, IonButton, IonIcon, IonSpinner, PageHeaderComponent]
})
export class ProjectDetailPage implements OnInit, OnDestroy {
    project?: Project;
    members: ProjectMember[] = [];
    isLoading = true;
    notFound = false;
    removingId: string | null = null;
    initialSync = false;
    readonly typeLabels = MEMBER_TYPE_LABELS;
    private syncWatch?: Subscription;

    constructor(
        private route: ActivatedRoute,
        private projectsService: ProjectsService,
        private modalCtrl: ModalController,
        private alertCtrl: AlertController,
        private toastService: ToastService
    ) {
        addIcons({ createOutline, peopleOutline, personAddOutline, trashOutline });
    }

    get projectId(): string {
        return this.route.snapshot.paramMap.get('id') ?? '';
    }

    get copies(): string[] {
        return this.project?.emailCopies ? this.project.emailCopies.split(',').filter(Boolean) : [];
    }

    ngOnInit() {
        this.isLoading = true;
        this.projectsService.getById(this.projectId).subscribe({
            next: (project) => {
                this.project = project;
                this.syncWatch = this.projectsService.watchInitialSync().subscribe(syncing => {
                    this.initialSync = syncing;
                    this.loadMembers();
                });
            },
            error: (error) => {
                this.isLoading = false;
                this.notFound = error?.status === 404;
                if (!this.notFound) this.toastService.error('No se pudo cargar el proyecto');
            }
        });
    }

    ngOnDestroy() {
        this.syncWatch?.unsubscribe();
    }

    private loadMembers() {
        this.projectsService.getMembers(this.projectId).subscribe({
            next: (members) => {
                this.members = members;
                this.isLoading = false;
            },
            error: () => {
                this.isLoading = false;
                this.toastService.error('No se pudieron cargar los miembros');
            }
        });
    }

    initial(member: ProjectMember): string {
        return (member.name || member.email).trim().charAt(0).toUpperCase();
    }

    async openEdit() {
        if (!this.project) return;
        const modal = await this.modalCtrl.create({
            component: ProjectModalComponent,
            componentProps: { project: this.project, mode: 'edit' },
            cssClass: 'client-modal',
            backdropDismiss: true
        });
        await modal.present();
        const { data, role } = await modal.onWillDismiss();
        if (role === 'save' && data) {
            this.project = data;
            this.loadMembers();
        }
    }

    async openAddMembers() {
        if (!this.project) return;
        const modal = await this.modalCtrl.create({
            component: ProjectMembersModalComponent,
            componentProps: { projectId: this.project.id, projectName: this.project.name },
            cssClass: 'client-modal',
            backdropDismiss: true
        });
        await modal.present();
        const { role } = await modal.onWillDismiss();
        if (role === 'save') this.loadMembers();
    }

    async confirmRemove(member: ProjectMember) {
        const alert = await this.alertCtrl.create({
            header: 'Quitar acceso',
            message: `¿Quitar a ${member.name || member.email} de ${this.project?.name}? Ya no podrá ver sus actas.`,
            cssClass: 'custom-alert',
            buttons: [
                { text: 'Cancelar', role: 'cancel', cssClass: 'alert-button-cancel' },
                { text: 'Quitar', role: 'destructive', cssClass: 'alert-button-delete', handler: () => this.remove(member) }
            ]
        });
        await alert.present();
    }

    private remove(member: ProjectMember) {
        this.removingId = member.id;
        this.projectsService.removeMember(this.projectId, member.id).subscribe({
            next: async () => {
                this.removingId = null;
                this.members = this.members.filter(m => m.id !== member.id);
                await this.toastService.success('Acceso removido correctamente');
            },
            error: async (error) => {
                this.removingId = null;
                await this.toastService.error(error?.error?.message || 'No se pudo quitar al miembro');
            }
        });
    }
}
