import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { IonButton, IonContent, IonIcon, IonLabel, IonSegment, IonSegmentButton, IonSpinner } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { addOutline, businessOutline, documentTextOutline, folderOutline, lockClosedOutline, syncOutline } from 'ionicons/icons';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';
import { ToastService } from '../../../shared/services/toast.service';
import { FilterAutocompleteComponent, FilterOption } from '../../../employee/minutes/components/filter-autocomplete/filter-autocomplete.component';
import { MinutesService } from '../../../employee/minutes/services/minutes.service';
import { MinuteListItem } from '../../../employee/minutes/models/minute.model';
import { AdminMinuteStatus, AdminMinutesService } from './services/admin-minutes.service';

const PAGE_SIZE = 20;
/** Estados de recapmeeting: 0 finalizada, 1 borrador, 3 por calificar, 4 borrador en edición. */
const STATE_LABELS: Record<string, string> = { '0': 'Finalizada', '1': 'Borrador', '3': 'Por calificar', '4': 'En edición' };

@Component({
    selector: 'app-admin-minutes',
    templateUrl: './minutes.page.html',
    styleUrls: ['../clients/clients.page.scss', './minutes.page.scss'],
    standalone: true,
    imports: [
        CommonModule, IonContent, IonButton, IonIcon, IonSpinner, IonSegment, IonSegmentButton, IonLabel,
        PageHeaderComponent, FilterAutocompleteComponent
    ]
})
export class AdminMinutesPage implements OnInit, OnDestroy {
    minutes: MinuteListItem[] = [];
    total = 0;
    page = 1;
    isLoading = false;
    isSyncing = false;
    search = '';
    status: AdminMinuteStatus = 'all';
    clientId = '';
    projectId = '';
    clientOptions: FilterOption[] = [];
    projectOptions: FilterOption[] = [];
    private searchTimer?: ReturnType<typeof setTimeout>;

    constructor(
        private adminMinutesService: AdminMinutesService,
        private minutesService: MinutesService,
        private router: Router,
        private toastService: ToastService
    ) {
        addIcons({ addOutline, businessOutline, documentTextOutline, folderOutline, lockClosedOutline, syncOutline });
    }

    get hasMore(): boolean {
        return this.minutes.length < this.total;
    }

    get hasFilters(): boolean {
        return !!this.search || this.status !== 'all' || !!this.clientId || !!this.projectId;
    }

    ngOnInit() {
        this.minutesService.getMyClients().subscribe({
            next: (clients) => (this.clientOptions = clients.map(c => ({ id: c.id, name: c.name }))),
        });
        this.loadProjects();
        this.load(true);
    }

    /** Al volver del detalle o de crear, recarga para ver los cambios. */
    ionViewWillEnter() {
        if (this.minutes.length > 0) this.load(true);
    }

    ngOnDestroy() {
        clearTimeout(this.searchTimer);
    }

    load(reset: boolean) {
        if (reset) this.page = 1;
        this.isLoading = true;
        this.adminMinutesService.getPage(this.page, PAGE_SIZE, {
            search: this.search, status: this.status, clientId: this.clientId || undefined, projectId: this.projectId || undefined,
        }).subscribe({
            next: (result) => {
                this.minutes = reset ? result.items : [...this.minutes, ...result.items];
                this.total = result.total;
                this.isLoading = false;
            },
            error: () => {
                this.isLoading = false;
                this.toastService.error('No se pudieron cargar las actas');
            }
        });
    }

    loadMore() {
        this.page++;
        this.load(false);
    }

    onSearchChange(value: string) {
        this.search = value;
        clearTimeout(this.searchTimer);
        this.searchTimer = setTimeout(() => this.load(true), 300);
    }

    onStatusChange(value: unknown) {
        this.status = (value as AdminMinuteStatus) || 'all';
        this.load(true);
    }

    onClientChange(value: string | undefined) {
        this.clientId = value || '';
        this.projectId = '';
        this.loadProjects();
        this.load(true);
    }

    onProjectChange(value: string | undefined) {
        this.projectId = value || '';
        this.load(true);
    }

    private loadProjects() {
        this.minutesService.getMyProjects(this.clientId || undefined).subscribe({
            next: (projects) => (this.projectOptions = projects.map(p => ({ id: p.id, name: p.name }))),
        });
    }

    stateLabel(item: MinuteListItem): string {
        return STATE_LABELS[item.Contac.state] ?? item.Contac.state;
    }

    authorName(item: MinuteListItem): string {
        return `${item.User?.firstname ?? ''} ${item.User?.lastname ?? ''}`.trim() || item.User?.email || '';
    }

    /** Texto plano del acta para la vista previa de la fila. */
    excerpt(item: MinuteListItem): string {
        const text = (item.Contac.description || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
        const div = document.createElement('textarea');
        div.innerHTML = text;
        const decoded = div.value;
        return decoded.length > 160 ? `${decoded.slice(0, 159)}…` : decoded;
    }

    open(item: MinuteListItem) {
        this.router.navigate(['/admin/operation/minutes', item.Contac.id]);
    }

    create() {
        this.router.navigate(['/admin/operation/minutes/new']);
    }

    syncNow() {
        if (this.isSyncing) return;
        this.isSyncing = true;
        this.adminMinutesService.sync().subscribe({
            next: async (result) => {
                this.isSyncing = false;
                if ('running' in result) {
                    await this.toastService.info('Ya hay una sincronización en curso');
                } else {
                    await this.toastService.success(`Actas: ${result.created} nuevas, ${result.updated} actualizadas, ${result.removed} eliminadas`);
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
