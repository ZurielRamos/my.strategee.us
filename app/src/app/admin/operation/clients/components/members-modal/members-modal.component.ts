import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ModalController } from '@ionic/angular/standalone';
import { BaseModalComponent } from '../../../../../shared/components/base-modal/base-modal.component';
import { ToastService } from '../../../../../shared/services/toast.service';
import { ClientsService } from '../../services/clients.service';

const MAX_EMAILS = 50;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Invita a nuevos miembros al cliente: los correos se separan con comas, espacios o saltos de línea. */
@Component({
    selector: 'app-members-modal',
    templateUrl: './members-modal.component.html',
    styleUrls: ['./members-modal.component.scss'],
    standalone: true,
    providers: [ModalController],
    imports: [CommonModule, FormsModule, BaseModalComponent]
})
export class MembersModalComponent {
    @Input() clientId!: string;
    @Input() clientName = '';

    text = '';
    isSubmitting = false;

    constructor(
        private modalCtrl: ModalController,
        private clientsService: ClientsService,
        private toastService: ToastService
    ) { }

    get emails(): string[] {
        const unique = new Set(this.text.split(/[\s,;]+/).map(e => e.trim().toLowerCase()).filter(Boolean));
        return [...unique];
    }

    get invalidEmails(): string[] {
        return this.emails.filter(email => !EMAIL_PATTERN.test(email));
    }

    get canSave(): boolean {
        const count = this.emails.length;
        return count > 0 && count <= MAX_EMAILS && this.invalidEmails.length === 0;
    }

    get hint(): string {
        const count = this.emails.length;
        if (count > MAX_EMAILS) return `Máximo ${MAX_EMAILS} correos a la vez (hay ${count}).`;
        if (this.invalidEmails.length > 0) return `Correo no válido: ${this.invalidEmails.join(', ')}`;
        return count > 0 ? `${count} ${count === 1 ? 'persona recibirá' : 'personas recibirán'} una invitación.` : '';
    }

    onDismiss() {
        this.modalCtrl.dismiss();
    }

    onConfirm() {
        if (!this.canSave || this.isSubmitting) return;
        this.isSubmitting = true;
        this.clientsService.addMembers(this.clientId, this.emails).subscribe({
            next: async (members) => {
                await this.toastService.success(members.length === 1 ? 'Miembro invitado correctamente' : `${members.length} miembros invitados correctamente`);
                this.modalCtrl.dismiss(members, 'save');
            },
            error: async (error) => {
                const message = error?.error?.message;
                await this.toastService.error(Array.isArray(message) ? message.join(' ') : message || 'No se pudo invitar a los miembros');
                this.isSubmitting = false;
            }
        });
    }
}
