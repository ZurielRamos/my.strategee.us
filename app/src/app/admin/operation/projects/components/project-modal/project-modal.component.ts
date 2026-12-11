import { Component, Input, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { IonToggle, ModalController } from '@ionic/angular/standalone';
import { BaseModalComponent } from '../../../../../shared/components/base-modal/base-modal.component';
import { TextInputComponent } from '../../../../../shared/components/text-input/text-input.component';
import { TextareaInputComponent } from '../../../../../shared/components/textarea-input/textarea-input.component';
import { FormSelectComponent, SelectOption } from '../../../../../shared/components/form-select/form-select.component';
import { ToastService } from '../../../../../shared/services/toast.service';
import { ClientsService } from '../../../clients/services/clients.service';
import { Project } from '../../models/project.model';
import { ProjectsService } from '../../services/projects.service';

/** Mismas restricciones de logo que Recapmeeting. */
const LOGO_TYPES = ['image/jpeg', 'image/png', 'image/gif'];
const LOGO_MAX_BYTES = 10 * 1024 * 1024;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Component({
    selector: 'app-project-modal',
    templateUrl: './project-modal.component.html',
    styleUrls: ['../../../clients/components/client-modal/client-modal.component.scss', './project-modal.component.scss'],
    standalone: true,
    providers: [ModalController],
    imports: [CommonModule, ReactiveFormsModule, IonToggle, BaseModalComponent, TextInputComponent, TextareaInputComponent, FormSelectComponent]
})
export class ProjectModalComponent implements OnInit {
    @Input() project?: Project;
    @Input() mode: 'create' | 'edit' = 'create';
    /** Cliente preseleccionado al crear desde el detalle de un cliente. */
    @Input() clientId?: string;

    form!: FormGroup;
    clientOptions: SelectOption[] = [];
    isSubmitting = false;
    logoFile: File | null = null;
    logoPreview: string | null = null;
    logoError = '';

    constructor(
        private fb: FormBuilder,
        private modalCtrl: ModalController,
        private projectsService: ProjectsService,
        private clientsService: ClientsService,
        private toastService: ToastService
    ) { }

    ngOnInit() {
        this.form = this.fb.group({
            clientId: [this.project?.clientId || this.clientId || '', [Validators.required]],
            name: [this.project?.name || '', [Validators.required, Validators.maxLength(100)]],
            description: [this.project?.description || '', [Validators.required, Validators.maxLength(300)]],
            startNumber: [{ value: this.project?.startNumber ?? 1, disabled: this.numberLocked }, [Validators.required, Validators.min(1)]],
            emailCopies: [this.project?.emailCopies?.split(',').join(', ') || ''],
            isActive: [this.project?.isActive ?? true]
        });
        this.logoPreview = this.project?.logoUrl ?? null;
        // Clientes activos (más el actual si está inactivo), como en el formulario de Recapmeeting.
        this.clientsService.getPage(1, 100, '', 'all').subscribe({
            next: (page) => {
                this.clientOptions = page.items
                    .filter(client => client.isActive || client.id === this.form.value.clientId)
                    .map(client => ({ value: client.id, label: client.name }));
            },
            error: () => this.toastService.error('No se pudieron cargar los clientes')
        });
    }

    get title(): string {
        return this.mode === 'edit' ? 'Editar Proyecto' : 'Nuevo Proyecto';
    }

    /** Con actas, el número inicial ya no se puede cambiar (igual que en Recapmeeting). */
    get numberLocked(): boolean {
        return (this.project?.minutesCount ?? 0) > 0;
    }

    get copies(): string[] {
        return String(this.form?.get('emailCopies')?.value || '').split(/[\s,;]+/).map(e => e.trim().toLowerCase()).filter(Boolean);
    }

    get invalidCopies(): string[] {
        return this.copies.filter(email => !EMAIL_PATTERN.test(email));
    }

    get canSave(): boolean {
        return this.form.valid && (this.mode === 'edit' || !!this.logoFile) && !this.logoError && this.invalidCopies.length === 0;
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
        const value = this.form.getRawValue();
        const payload = {
            clientId: value.clientId,
            name: value.name,
            description: value.description,
            emailCopies: this.copies,
            ...(this.numberLocked ? {} : { startNumber: Number(value.startNumber) }),
            ...(this.mode === 'edit' ? { isActive: value.isActive } : {})
        };
        const request = this.mode === 'edit' && this.project
            ? this.projectsService.update(this.project.id, payload, this.logoFile)
            : this.projectsService.create(payload, this.logoFile as File);

        request.subscribe({
            next: async (project) => {
                await this.toastService.success(this.mode === 'edit' ? 'Cambios guardados correctamente' : 'Proyecto creado correctamente');
                this.modalCtrl.dismiss(project, 'save');
            },
            error: async (error) => {
                const message = error?.error?.message;
                await this.toastService.error(Array.isArray(message) ? message.join(' ') : message || 'Error al guardar el proyecto');
                this.isSubmitting = false;
            }
        });
    }
}
