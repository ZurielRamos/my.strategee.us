import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { IonContent, IonButton, IonIcon, IonSpinner, IonSegment, IonSegmentButton, IonLabel, ModalController } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { addOutline, peopleCircleOutline, syncOutline } from 'ionicons/icons';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';
import { ToastService } from '../../../shared/services/toast.service';
import { ClientCardComponent } from './components/client-card/client-card.component';
import { ClientModalComponent } from './components/client-modal/client-modal.component';
import { ClientsService } from './services/clients.service';
import { Client, ClientStatusFilter } from './models/client.model';

const PAGE_SIZE = 24;

@Component({
    selector: 'app-clients',
    templateUrl: './clients.page.html',
    styleUrls: ['./clients.page.scss'],
    standalone: true,
    providers: [ModalController],
    imports: [
        CommonModule,
        IonContent,
        IonButton,
        IonIcon,
        IonSpinner,
        IonSegment,
        IonSegmentButton,
        IonLabel,
        PageHeaderComponent,
        ClientCardComponent
    ]
})
export class ClientsPage implements OnInit, OnDestroy {
    clients: Client[] = [];
    total = 0;
    page = 1;
    isLoading = false;
    isSyncing = false;
    /** La importación inicial desde Recapmeeting aún no termina. */
    initialSync = false;
    private syncWatch?: Subscription;
    searchTerm = '';
    status: ClientStatusFilter = 'all';
    private searchTimer?: ReturnType<typeof setTimeout>;

    constructor(
        private clientsService: ClientsService,
        private router: Router,
        private modalCtrl: ModalController,
        private toastService: ToastService
    ) {
        addIcons({ addOutline, peopleCircleOutline, syncOutline });
    }

    ngOnInit() {
        this.syncWatch = this.clientsService.watchInitialSync().subscribe(syncing => {
            this.initialSync = syncing;
            this.load(true);
        });
    }

    ngOnDestroy() {
        this.syncWatch?.unsubscribe();
        clearTimeout(this.searchTimer);
    }

    get hasMore(): boolean {
        return this.clients.length < this.total;
    }

    load(reset: boolean) {
        if (reset) {
            this.page = 1;
        }
        this.isLoading = true;
        this.clientsService.getPage(this.page, PAGE_SIZE, this.searchTerm, this.status).subscribe({
            next: (result) => {
                this.clients = reset ? result.items : [...this.clients, ...result.items];
                this.total = result.total;
                this.isLoading = false;
            },
            error: () => {
                this.isLoading = false;
                this.toastService.error('No se pudieron cargar los clientes');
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
        this.status = (value as ClientStatusFilter) || 'all';
        this.load(true);
    }

    openDetail(client: Client) {
        this.router.navigate(['/admin/operation/clients', client.id]);
    }

    async openModal(client?: Client) {
        const modal = await this.modalCtrl.create({
            component: ClientModalComponent,
            componentProps: { client, mode: client ? 'edit' : 'create' },
            cssClass: 'client-modal',
            backdropDismiss: true
        });
        await modal.present();
        const { role } = await modal.onWillDismiss();
        if (role === 'save') {
            this.load(true);
        }
    }

    /** Reimporta todos los clientes desde recapmeeting (la sincronización normal corre sola cada hora). */
    syncNow() {
        if (this.isSyncing) return;
        this.isSyncing = true;
        this.clientsService.sync().subscribe({
            next: async (result) => {
                this.isSyncing = false;
                if ('running' in result) {
                    await this.toastService.info('Ya hay una sincronización en curso');
                } else {
                    const m = result.members;
                    await this.toastService.success(
                        `Clientes: ${result.created} nuevos, ${result.updated} actualizados, ${result.removed} eliminados. ` +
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
