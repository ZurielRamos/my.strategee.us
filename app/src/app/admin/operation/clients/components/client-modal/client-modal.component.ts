import { Component, Input, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { IonToggle, ModalController } from '@ionic/angular/standalone';
import { BaseModalComponent } from '../../../../../shared/components/base-modal/base-modal.component';
import { TextInputComponent } from '../../../../../shared/components/text-input/text-input.component';
import { TextareaInputComponent } from '../../../../../shared/components/textarea-input/textarea-input.component';
import { ToastService } from '../../../../../shared/services/toast.service';
import { Client } from '../../models/client.model';
import { ClientsService } from '../../services/clients.service';

/** Mismas restricciones de logo que Recapmeeting. */
const LOGO_TYPES = ['image/jpeg', 'image/png', 'image/gif'];
const LOGO_MAX_BYTES = 10 * 1024 * 1024;

@Component({
    selector: 'app-client-modal',
    templateUrl: './client-modal.component.html',
    styleUrls: ['./client-modal.component.scss'],
    standalone: true,
    providers: [ModalController],
    imports: [
        CommonModule,
        ReactiveFormsModule,
        IonToggle,
        BaseModalComponent,
        TextInputComponent,
        TextareaInputComponent
    ]
})
export class ClientModalComponent implements OnInit {
    @Input() client?: Client;
    @Input() mode: 'create' | 'edit' = 'create';

    form!: FormGroup;
    isSubmitting = false;
    logoFile: File | null = null;
    logoPreview: string | null = null;
    logoError = '';

    constructor(
        private fb: FormBuilder,
        private modalCtrl: ModalController,
        private clientsService: ClientsService,
        private toastService: ToastService
    ) { }

    ngOnInit() {
        this.form = this.fb.group({
            name: [this.client?.name || '', [Validators.required, Validators.maxLength(100)]],
            description: [this.client?.description || '', [Validators.required, Validators.maxLength(300)]],
            isActive: [this.client?.isActive ?? true]
        });
        this.logoPreview = this.client?.logoUrl ?? null;
    }

    get title(): string {
        return this.mode === 'edit' ? 'Editar Cliente' : 'Nuevo Cliente';
    }

    /** Al crear el logo es obligatorio; al editar se conserva el actual si no se elige otro. */
    get canSave(): boolean {
        return this.form.valid && (this.mode === 'edit' || !!this.logoFile) && !this.logoError;
    }

    onLogoSelected(event: Event) {
        const file = (event.target as HTMLInputElement).files?.[0];
        if (!file) return;
        this.logoError = '';
        if (!LOGO_TYPES.includes(file.type)) {
            this.logoError = 'La imagen no es jpg, gif ni png.';
        } else if (file.size > LOGO_MAX_BYTES) {
            this.logoError = 'La imagen supera el máximo de 10 MB.';
        }
        if (this.logoError) {
            this.logoFile = null;
            return;
        }
        this.logoFile = file;
        const reader = new FileReader();
        reader.onload = () => (this.logoPreview = reader.result as string);
        reader.readAsDataURL(file);
    }

    onDismiss() {
        this.modalCtrl.dismiss();
    }

    onConfirm() {
        if (!this.canSave || this.isSubmitting) return;
        this.isSubmitting = true;

        const value = this.form.value;
        const request = this.mode === 'edit' && this.client
            ? this.clientsService.update(this.client.id, value, this.logoFile)
            : this.clientsService.create({ name: value.name, description: value.description, isActive: value.isActive }, this.logoFile as File);

        request.subscribe({
            next: async (response) => {
                await this.toastService.success(this.mode === 'edit' ? 'Cambios guardados correctamente' : 'Cliente creado correctamente');
                this.modalCtrl.dismiss(response, 'save');
            },
            error: async (error) => {
                const message = error?.error?.message;
                await this.toastService.error(Array.isArray(message) ? message.join(' ') : message || 'Error al guardar el cliente');
                this.isSubmitting = false;
            }
        });
    }
}
