import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { IonButton, IonContent, IonIcon, IonLabel, IonSegment, IonSegmentButton, IonSpinner, ModalController } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { addOutline, folderOpenOutline, syncOutline } from 'ionicons/icons';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';
import { ToastService } from '../../../shared/services/toast.service';
import { ClientsService } from '../clients/services/clients.service';
import { Client } from '../clients/models/client.model';
import { ProjectCardComponent } from './components/project-card/project-card.component';
import { ProjectModalComponent } from './components/project-modal/project-modal.component';
import { Project, ProjectStatusFilter } from './models/project.model';
import { ProjectsService } from './services/projects.service';

const PAGE_SIZE = 24;

@Component({
    selector: 'app-projects',
    templateUrl: './projects.page.html',
    styleUrls: ['../clients/clients.page.scss', './projects.page.scss'],
    standalone: true,
    providers: [ModalController],
    imports: [
        CommonModule, FormsModule, IonContent, IonButton, IonIcon, IonSpinner, IonSegment, IonSegmentButton, IonLabel,
        PageHeaderComponent, ProjectCardComponent
    ]
})
export class ProjectsPage implements OnInit, OnDestroy {
    projects: Project[] = [];
    clients: Client[] = [];
    total = 0;
    page = 1;
    isLoading = false;
    isSyncing = false;
    initialSync = false;
    searchTerm = '';
    status: ProjectStatusFilter = 'all';
    clientId = '';
    private searchTimer?: ReturnType<typeof setTimeout>;
    private syncWatch?: Subscription;

    constructor(
        private projectsService: ProjectsService,
        private clientsService: ClientsService,
        private router: Router,
        private modalCtrl: ModalController,
        private toastService: ToastService
    ) {
        addIcons({ addOutline, folderOpenOutline, syncOutline });
    }

    get hasMore(): boolean {
        return this.projects.length < this.total;
    }

    get hasFilters(): boolean {
        return !!this.searchTerm || this.status !== 'all' || !!this.clientId;
    }

    ngOnInit() {
        this.clientsService.getPage(1, 100, '', 'all').subscribe({ next: (page) => (this.clients = page.items) });
        this.syncWatch = this.projectsService.watchInitialSync().subscribe(syncing => {
            this.initialSync = syncing;
            this.load(true);
        });
    }

    ngOnDestroy() {
        this.syncWatch?.unsubscribe();
        clearTimeout(this.searchTimer);
    }

    load(reset: boolean) {
        if (reset) this.page = 1;
        this.isLoading = true;
        this.projectsService.getPage(this.page, PAGE_SIZE, this.searchTerm, this.status, this.clientId || undefined).subscribe({
            next: (result) => {
                this.projects = reset ? result.items : [...this.projects, ...result.items];
                this.total = result.total;
                this.isLoading = false;
            },
            error: () => {
                this.isLoading = false;
                this.toastService.error('No se pudieron cargar los proyectos');
            }
        });
    }

    loadMore() {
        this.page++;
        this.load(false);
    }

    onSearchChange(value: string) {
        this.searchTerm = value;
        clearTimeout(this.searchTimer);
        this.searchTimer = setTimeout(() => this.load(true), 300);
    }

    onStatusChange(value: unknown) {
        this.status = (value as ProjectStatusFilter) || 'all';
        this.load(true);
    }

    onClientChange() {
        this.load(true);
    }

    openDetail(project: Project) {
        this.router.navigate(['/admin/operation/projects', project.id]);
    }

    async openCreate() {
        const modal = await this.modalCtrl.create({
            component: ProjectModalComponent,
            componentProps: { mode: 'create', clientId: this.clientId || undefined },
            cssClass: 'client-modal',
            backdropDismiss: true
        });
        await modal.present();
        const { data, role } = await modal.onWillDismiss();
        if (role === 'save' && data?.id) {
            this.openDetail(data);
        }
    }

    /** Reimporta proyectos y miembros desde Recapmeeting (la sincronización normal corre sola cada hora). */
    syncNow() {
        if (this.isSyncing) return;
        this.isSyncing = true;
        this.projectsService.sync().subscribe({
            next: async (result: any) => {
                this.isSyncing = false;
                if (result?.running) {
                    await this.toastService.info('Ya hay una sincronización en curso');
                } else {
                    const p = result.projects, m = result.members;
                    await this.toastService.success(
                        `Proyectos: ${p.created} nuevos, ${p.updated} actualizados, ${p.removed} eliminados. ` +
                        `Miembros: ${m.created} nuevos, ${m.updated} actualizados, ${m.removed} eliminados`
                    );
                }
                this.load(true);
            },
            error: async (error) => {
                this.isSyncing = false;
                await this.toastService.error(error?.error?.message || 'No se pudo sincronizar con Recapmeeting');
            }
        });
    }
}
