import { Component, Input, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ModalController } from '@ionic/angular/standalone';
import { BaseModalComponent } from '../../../../shared/components/base-modal/base-modal.component';
import { FormSelectComponent, SelectOption } from '../../../../shared/components/form-select/form-select.component';
import { TextareaInputComponent } from '../../../../shared/components/textarea-input/textarea-input.component';
import { EmployeeHealth, HealthItem } from '../../../../shared/models/employee-health.model';
import { EmployeeHealthService } from '../../../../shared/services/employee-health.service';
import { ToastService } from '../../../../shared/services/toast.service';

const SEPARATOR = ' - ';

@Component({
    selector: 'app-edit-health-modal',
    templateUrl: './edit-health-modal.component.html',
    standalone: true,
    providers: [ModalController],
    imports: [CommonModule, ReactiveFormsModule, BaseModalComponent, FormSelectComponent, TextareaInputComponent],
})
export class EditHealthModalComponent implements OnInit {
    @Input() health: EmployeeHealth | null = null;

    form!: FormGroup;
    isSubmitting = false;

    bloodTypeOptions: SelectOption[] = [
        ...['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((v) => ({ value: v, label: v })),
        { value: 'NO_SABE', label: 'No lo sé' },
    ];

    constructor(
        private fb: FormBuilder,
        private modalCtrl: ModalController,
        private healthService: EmployeeHealthService,
        private toastService: ToastService,
    ) {}

    ngOnInit() {
        const h = this.health;
        this.form = this.fb.group({
            bloodType: [h?.bloodType ?? '', Validators.required],
            allergies: [this.toText(h?.allergies), [Validators.required, this.nonBlank]],
            conditions: [this.toText(h?.conditions), [Validators.required, this.nonBlank]],
            medications: [this.toText(h?.medications), [Validators.required, this.nonBlank]],
            otherInfo: [h?.otherInfo ?? '', [Validators.required, this.nonBlank, Validators.maxLength(500)]],
        });
    }

    private nonBlank = (c: { value: string }) => (c.value?.trim() ? null : { required: true });

    private toText(items?: HealthItem[]): string {
        return (items ?? []).map((i) => (i.detail ? `${i.name}${SEPARATOR}${i.detail}` : i.name)).join('\n');
    }

    private toItems(text: string): HealthItem[] {
        return text
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean)
            .map((line) => {
                const idx = line.indexOf(SEPARATOR);
                if (idx === -1) return { name: line };
                return { name: line.slice(0, idx).trim(), detail: line.slice(idx + SEPARATOR.length).trim() || undefined };
            });
    }

    onDismiss() {
        this.modalCtrl.dismiss(null, 'cancel');
    }

    onConfirm() {
        if (this.form.invalid || this.isSubmitting) return;
        this.isSubmitting = true;
        const v = this.form.value;
        this.healthService
            .updateMine({
                bloodType: v.bloodType,
                allergies: this.toItems(v.allergies),
                conditions: this.toItems(v.conditions),
                medications: this.toItems(v.medications),
                otherInfo: v.otherInfo.trim(),
            })
            .subscribe({
                next: async (health) => {
                    await this.toastService.success('Información de salud actualizada');
                    this.modalCtrl.dismiss({ health }, 'save');
                },
                error: async (err) => {
                    const msg = err?.error?.message || 'No se pudo guardar la información de salud';
                    await this.toastService.error(Array.isArray(msg) ? msg.join(', ') : msg);
                    this.isSubmitting = false;
                },
            });
    }
}
