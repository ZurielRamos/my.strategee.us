import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { AlertController, IonButton, IonContent, IonIcon, IonSpinner, ModalController } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { addOutline, createOutline, mailOutline, peopleOutline, personAddOutline, trashOutline } from 'ionicons/icons';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header.component';
import { ToastService } from '../../../../shared/services/toast.service';
import { ClientModalComponent } from '../components/client-modal/client-modal.component';
import { MembersModalComponent } from '../components/members-modal/members-modal.component';
import { Client, ClientMember, ClientMemberStatus } from '../models/client.model';
import { ClientsService } from '../services/clients.service';

const STATUS_LABELS: Record<ClientMemberStatus, string> = {
    active: 'Activo',
    pending: 'Invitación pendiente',
    disabled: 'Deshabilitado'
};

@Component({
    selector: 'app-client-detail',
    templateUrl: './client-detail.page.html',
    styleUrls: ['./client-detail.page.scss'],
    standalone: true,
    providers: [ModalController, AlertController],
    imports: [CommonModule, IonContent, IonButton, IonIcon, IonSpinner, PageHeaderComponent]
})
export class ClientDetailPage implements OnInit, OnDestroy {
    client?: Client;
    members: ClientMember[] = [];
    isLoading = true;
    notFound = false;
    removingId: string | null = null;
    /** La importación inicial desde Recapmeeting aún no termina: la lista de miembros puede estar incompleta. */
    initialSync = false;
    private syncWatch?: Subscription;

    constructor(
        private route: ActivatedRoute,
        private clientsService: ClientsService,
        private modalCtrl: ModalController,
        private alertCtrl: AlertController,
        private toastService: ToastService
    ) {
        addIcons({ addOutline, createOutline, mailOutline, peopleOutline, personAddOutline, trashOutline });
    }

    get clientId(): string {
        return this.route.snapshot.paramMap.get('id') ?? '';
    }

    ngOnInit() {
        this.load();
    }

    load() {
        this.isLoading = true;
        this.clientsService.getById(this.clientId).subscribe({
            next: (client) => {
                this.client = client;
                this.syncWatch?.unsubscribe();
                this.syncWatch = this.clientsService.watchInitialSync().subscribe(syncing => {
                    this.initialSync = syncing;
                    this.loadMembers();
                });
            },
            error: (error) => {
                this.isLoading = false;
                this.notFound = error?.status === 404;
                if (!this.notFound) this.toastService.error('No se pudo cargar el cliente');
            }
        });
    }

    ngOnDestroy() {
        this.syncWatch?.unsubscribe();
    }

    private loadMembers() {
        this.clientsService.getMembers(this.clientId).subscribe({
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

    statusLabel(member: ClientMember): string {
        return STATUS_LABELS[member.status];
    }

    initial(member: ClientMember): string {
        return (member.name || member.email).trim().charAt(0).toUpperCase();
    }

    async openEdit() {
        if (!this.client) return;
        const modal = await this.modalCtrl.create({
            component: ClientModalComponent,
            componentProps: { client: this.client, mode: 'edit' },
            cssClass: 'client-modal',
            backdropDismiss: true
        });
        await modal.present();
        const { role } = await modal.onWillDismiss();
        if (role === 'save') {
            this.clientsService.getById(this.clientId).subscribe(client => (this.client = client));
        }
    }

    async openAddMembers() {
        if (!this.client) return;
        const modal = await this.modalCtrl.create({
            component: MembersModalComponent,
            componentProps: { clientId: this.client.id, clientName: this.client.name },
            cssClass: 'client-modal',
            backdropDismiss: true
        });
        await modal.present();
        const { role } = await modal.onWillDismiss();
        if (role === 'save') {
            this.loadMembers();
        }
    }

    async confirmRemove(member: ClientMember) {
        const alert = await this.alertCtrl.create({
            header: 'Quitar miembro',
            message: `¿Quitar a ${member.name || member.email} de ${this.client?.name}? Recibirá un aviso por correo.`,
            cssClass: 'custom-alert',
            buttons: [
                { text: 'Cancelar', role: 'cancel', cssClass: 'alert-button-cancel' },
                {
                    text: 'Quitar',
                    role: 'destructive',
                    cssClass: 'alert-button-delete',
                    handler: () => this.remove(member)
                }
            ]
        });
        await alert.present();
    }

    private remove(member: ClientMember) {
        this.removingId = member.id;
        this.clientsService.removeMember(this.clientId, member.id).subscribe({
            next: async () => {
                this.removingId = null;
                this.members = this.members.filter(m => m.id !== member.id);
                await this.toastService.success('Miembro removido correctamente');
            },
            error: async (error) => {
                this.removingId = null;
                await this.toastService.error(error?.error?.message || 'No se pudo quitar al miembro');
            }
        });
    }
}
