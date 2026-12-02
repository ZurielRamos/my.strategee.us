import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AbstractControl, FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { IonContent, IonButton, IonIcon, IonSpinner, IonCheckbox } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
    checkmarkCircleOutline,
    alertCircleOutline,
    addOutline,
    trashOutline,
    arrowBackOutline,
    arrowForwardOutline,
    checkmarkOutline,
} from 'ionicons/icons';
import { environment } from 'src/environments/environment';
import { TextInputComponent } from '../../components/text-input/text-input.component';
import { SimpleDateInputComponent } from '../../components/simple-date-input/simple-date-input.component';
import { HealthListComponent } from './components/health-list/health-list.component';
import { PhoneInputComponent } from '../../components/phone-input/phone-input.component';
import { FormSelectComponent, SelectOption } from '../../components/form-select/form-select.component';
import { ErrorMessages, strictEmailValidator } from '../../helpers/field-validation';
import { LEGAL_VERSION } from '../../legal/legal-content';
import { GENDER_OPTIONS } from '../../../admin/employees/helpers/gender.helper';

type PageState = 'loading' | 'invalid' | 'form' | 'success';

@Component({
    selector: 'app-employee-registration',
    templateUrl: './employee-registration.page.html',
    styleUrls: ['./employee-registration.page.scss'],
    standalone: true,
    imports: [
        CommonModule,
        ReactiveFormsModule,
        IonContent,
        IonButton,
        IonIcon,
        IonSpinner,
        IonCheckbox,
        TextInputComponent,
        SimpleDateInputComponent,
        PhoneInputComponent,
        FormSelectComponent,
        HealthListComponent,
    ],
})
export class EmployeeRegistrationPage implements OnInit {
    private readonly currentYear = new Date().getFullYear();
    /** Rango de años del selector de fecha de nacimiento (de 16 a 90 años). */
    readonly minBirthYear = this.currentYear - 90;
    readonly maxBirthYear = this.currentYear - 16;

    /** Mensajes de error en lenguaje claro para los campos de este formulario. */
    readonly msgs: Record<'name' | 'documentNumber' | 'select' | 'address' | 'municipality' | 'neighborhood' | 'phone' | 'email' | 'relationship' | 'bloodType' | 'allergy' | 'condition' | 'medication' | 'otherInfo', ErrorMessages> = {
        name: {
            required: 'Este dato es obligatorio. Escríbelo con letras (mínimo 2).',
            minlength: 'Es muy corto: escribe al menos 2 letras.',
        },
        documentNumber: {
            required: 'Escribe el número de tu documento. Es obligatorio.',
            minlength: 'El número parece incompleto: debe tener al menos 5 caracteres.',
            pattern: 'Usa solo letras y números, sin puntos, comas, espacios ni guiones. Ejemplo: 1020304050.',
        },
        select: { required: 'Selecciona una opción de la lista desplegable.' },
        address: {
            required: 'Escribe la dirección donde vives. Ejemplo: Calle 123 #45-67, apto 301.',
        },
        municipality: { required: 'Escribe el municipio o ciudad donde vives. Ejemplo: Medellín.' },
        neighborhood: { required: 'Escribe el barrio o vereda donde vives. Ejemplo: Laureles.' },
        phone: {
            required: 'Escribe tu número de teléfono. Es obligatorio.',
            minlength: 'El número parece incompleto. Revisa que hayas escrito todos los dígitos.',
        },
        email: {
            required: 'Escribe un correo electrónico. Es obligatorio.',
            email: 'El correo no es válido. Debe tener el formato nombre@empresa.com: texto, luego @, y un dominio con punto (por ejemplo .com).',
        },
        bloodType: { required: 'Selecciona tu tipo de sangre. Si no lo conoces, elige "No lo sé".' },
        allergy: {
            required: 'Escribe tu alergia. Si no tienes ninguna, escribe "Ninguna".',
            minlength: 'Escribe al menos 2 letras. Si no tienes ninguna, escribe "Ninguna".',
        },
        condition: {
            required: 'Escribe tu condición médica. Si no tienes ninguna, escribe "Ninguna".',
            minlength: 'Escribe al menos 2 letras. Si no tienes ninguna, escribe "Ninguna".',
        },
        medication: {
            required: 'Escribe el medicamento. Si no tomas ninguno, escribe "Ninguna".',
            minlength: 'Escribe al menos 2 letras. Si no tomas ninguno, escribe "Ninguna".',
        },
        otherInfo: { required: 'Este dato es obligatorio. Si no tienes nada que agregar, escribe "Ninguna".' },
        relationship: { required: 'Indica qué es esta persona para ti. Ejemplo: madre, hermano, esposa.' },
    };

    readonly steps = ['Personal', 'Emergencia', 'Salud', 'Parafiscales', 'Términos'];
    readonly legalVersion = LEGAL_VERSION;
    readonly maxContacts = 3;

    state: PageState = 'loading';
    currentStep = 0;
    isSubmitting = false;
    errorMessage = '';


    form!: FormGroup;
    private token = '';

    constructor(
        private fb: FormBuilder,
        private route: ActivatedRoute,
        private http: HttpClient,
    ) {
        addIcons({
            checkmarkCircleOutline,
            alertCircleOutline,
            addOutline,
            trashOutline,
            arrowBackOutline,
            arrowForwardOutline,
            checkmarkOutline,
        });
    }

    ngOnInit() {
        this.token = this.route.snapshot.paramMap.get('token') || '';
        this.buildForm();
        this.http.get(`${environment.apiUrl}/public/employee-registration/${encodeURIComponent(this.token)}/options`).subscribe({
            next: () => (this.state = 'form'),
            error: () => (this.state = 'invalid'),
        });
    }

    private buildForm() {
        this.form = this.fb.group({
            personal: this.fb.group({
                firstName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
                lastName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
                documentType: ['CC', [Validators.required]],
                documentNumber: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(50), Validators.pattern(/^[A-Za-z0-9]+$/)]],
                birthDate: ['', [Validators.required]],
                gender: ['', [Validators.required]],
                address: ['', [Validators.required, Validators.maxLength(255)]],
                municipality: ['', [Validators.required, Validators.maxLength(100)]],
                neighborhood: ['', [Validators.required, Validators.maxLength(100)]],
                personalPhone: ['', [Validators.required, Validators.minLength(9)]],
                personalEmail: ['', [Validators.required, strictEmailValidator]],
                corporateEmail: ['', [Validators.required, strictEmailValidator]],
            }),
            emergencyContacts: this.fb.array([this.newContact()]),
            health: this.fb.group({
                bloodType: ['', [Validators.required]],
                allergies: this.fb.array([HealthListComponent.newItem(this.fb)]),
                conditions: this.fb.array([HealthListComponent.newItem(this.fb)]),
                medications: this.fb.array([HealthListComponent.newItem(this.fb)]),
                otherInfo: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(500)]],
            }),
            parafiscales: this.fb.group({
                eps: [''],
                arl: [''],
                fondoPension: [''],
                cajaCompensacion: [''],
            }),
            consent: this.fb.group({
                acceptTerms: [false, [Validators.requiredTrue]],
                acceptDataPolicy: [false, [Validators.requiredTrue]],
                confirmThirdParty: [false, [Validators.requiredTrue]],
            }),
            // Campo trampa anti-bots (oculto)
            website: [''],
        });
    }

    private newContact(): FormGroup {
        return this.fb.group({
            name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
            relationship: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
            phone: ['', [Validators.required, Validators.minLength(9)]],
            email: ['', [strictEmailValidator]],
        });
    }

    get contacts(): FormArray {
        return this.form.get('emergencyContacts') as FormArray;
    }

    get allergies(): FormArray { return this.form.get(['health', 'allergies']) as FormArray; }
    get conditions(): FormArray { return this.form.get(['health', 'conditions']) as FormArray; }
    get medications(): FormArray { return this.form.get(['health', 'medications']) as FormArray; }

    contactGroup(i: number): FormGroup {
        return this.contacts.at(i) as FormGroup;
    }

    addContact() {
        if (this.contacts.length < this.maxContacts) {
            this.contacts.push(this.newContact());
        }
    }

    removeContact(i: number) {
        if (this.contacts.length > 1) {
            this.contacts.removeAt(i);
        }
    }

    // ---------------------------------------------------------------- opciones
    get documentTypeOptions(): SelectOption[] {
        return [
            { value: 'CC', label: 'Cédula de Ciudadanía' },
            { value: 'CE', label: 'Cédula de Extranjería' },
            { value: 'PA', label: 'Pasaporte' },
            { value: 'TI', label: 'Tarjeta de Identidad' },
            { value: 'PPT', label: 'Permiso por Protección Temporal' },
            { value: 'PEP', label: 'Permiso Especial de Permanencia' },
        ];
    }
    get bloodTypeOptions(): SelectOption[] {
        return [
            ...['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(t => ({ value: t, label: t })),
            { value: 'NO_SABE', label: 'No lo sé' },
        ];
    }

    get genderOptions(): SelectOption[] {
        return GENDER_OPTIONS.map(g => ({ value: g.value, label: g.label }));
    }

    // ---------------------------------------------------------------- pasos
    private stepControl(step: number) {
        switch (step) {
            case 0: return this.form.get('personal')!;
            case 1: return this.contacts;
            case 2: return this.form.get('health')!;
            case 3: return this.form.get('parafiscales')!;
            default: return this.form.get('consent')!;
        }
    }

    get isStepValid(): boolean {
        return this.stepControl(this.currentStep).valid;
    }

    get isLastStep(): boolean {
        return this.currentStep === this.steps.length - 1;
    }

    next() {
        if (!this.isStepValid) {
            this.showStepErrors(this.currentStep);
            return;
        }
        this.errorMessage = '';
        if (!this.isLastStep) {
            this.currentStep++;
            this.scrollTop();
        }
    }

    /** Marca los campos del paso como tocados (se pintan en rojo) y lleva al primero con error. */
    private showStepErrors(step: number) {
        const control = this.stepControl(step);
        control.markAllAsTouched();
        this.markAllDirty(control);
        const count = this.countInvalid(control);
        this.errorMessage = count === 1
            ? 'Hay 1 campo por corregir. Revisa el que está marcado en rojo.'
            : `Hay ${count} campos por corregir. Revisa los que están marcados en rojo.`;
        // Esperar a que Angular pinte los errores antes de buscar el primero
        setTimeout(() => {
            const first = document.querySelector('.form-card .has-error, .form-card .consent-error') as HTMLElement | null;
            first?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 50);
    }

    private markAllDirty(control: AbstractControl) {
        control.markAsDirty({ onlySelf: true });
        const children = (control as any).controls;
        if (children) Object.values<AbstractControl>(children).forEach(c => this.markAllDirty(c));
    }

    /** Cuenta los controles (hoja) inválidos, para el mensaje de resumen. */
    private countInvalid(control: AbstractControl): number {
        const children = (control as any).controls;
        if (!children) return control.invalid ? 1 : 0;
        return Object.values<AbstractControl>(children).reduce((n, c) => n + this.countInvalid(c), 0);
    }

    consentError(name: string): boolean {
        const c = this.form.get(['consent', name]);
        return !!c && c.invalid && c.touched && c.dirty;
    }

    back() {
        if (this.currentStep > 0) {
            this.currentStep--;
            this.errorMessage = '';
            this.scrollTop();
        }
    }

    private scrollTop() {
        (document.querySelector('ion-content.registration-content') as HTMLIonContentElement | null)?.scrollToTop(200);
    }

    private healthItems(items: { name: string; detail: string }[]) {
        return items.map(i => ({ name: i.name, ...(i.detail ? { detail: i.detail } : {}) }));
    }

    // ---------------------------------------------------------------- envío
    submit() {
        if (this.isSubmitting) return;
        if (!this.form.valid) {
            // Llevar al usuario al primer paso que tenga errores
            const badStep = this.steps.findIndex((_, i) => this.stepControl(i).invalid);
            if (badStep !== this.currentStep) {
                this.currentStep = badStep;
            }
            this.showStepErrors(badStep);
            return;
        }
        this.isSubmitting = true;
        this.errorMessage = '';

        const value = this.form.getRawValue();
        const payload = {
            ...value.personal,
            emergencyContacts: value.emergencyContacts.map((c: any) => ({
                name: c.name,
                relationship: c.relationship,
                phone: c.phone,
                ...(c.email ? { email: c.email } : {}),
            })),
            health: {
                bloodType: value.health.bloodType,
                allergies: this.healthItems(value.health.allergies),
                conditions: this.healthItems(value.health.conditions),
                medications: this.healthItems(value.health.medications),
                otherInfo: value.health.otherInfo,
            },
            parafiscales: {
                eps: value.parafiscales.eps || null,
                arl: value.parafiscales.arl || null,
                fondoPension: value.parafiscales.fondoPension || null,
                cajaCompensacion: value.parafiscales.cajaCompensacion || null,
            },
            ...value.consent,
            termsVersion: LEGAL_VERSION,
            website: value.website || undefined,
        };

        this.http.post(`${environment.apiUrl}/public/employee-registration/${encodeURIComponent(this.token)}`, payload).subscribe({
            next: () => {
                this.isSubmitting = false;
                this.state = 'success';
            },
            error: (error: HttpErrorResponse) => {
                this.isSubmitting = false;
                const message = error.error?.message;
                this.errorMessage = Array.isArray(message)
                    ? message.join(', ')
                    : message || 'No se pudo enviar tu registro. Inténtalo de nuevo.';
            },
        });
    }
}
