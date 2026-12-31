import { Component } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, flush, tick } from '@angular/core/testing';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ModalController, provideIonicAngular } from '@ionic/angular/standalone';
import { BaseModalComponent, FIELD_ATTENTION_MS } from './base-modal.component';
import { TextInputComponent } from '../text-input/text-input.component';
import { ToastService } from '../../services/toast.service';

@Component({
    standalone: true,
    imports: [BaseModalComponent, ReactiveFormsModule, TextInputComponent],
    template: `
        <app-base-modal title="Prueba" confirmText="Enviar"
            [confirmDisabled]="!form.valid || otherReason" [loading]="loading"
            (modalConfirm)="confirmed = confirmed + 1">
            <form [formGroup]="form">
                <app-text-input formControlName="name" label="Nombre" [required]="true"></app-text-input>
                <div style="height: 1500px"></div>
                <textarea formControlName="reason" class="reason"></textarea>
            </form>
        </app-base-modal>`,
})
class HostComponent {
    form = new FormBuilder().group({
        name: ['', Validators.required],
        reason: ['', [Validators.required, Validators.minLength(5)]],
    });
    otherReason = false;
    loading = false;
    confirmed = 0;
}

describe('BaseModalComponent: campos que faltan', () => {
    let fixture: ComponentFixture<HostComponent>;
    let host: HostComponent;
    let modal: BaseModalComponent;
    let toast: { warning: jasmine.Spy };
    const el = () => fixture.nativeElement as HTMLElement;
    const button = () => el().querySelector('.primary-button') as HTMLElement & { disabled: boolean };

    beforeEach(async () => {
        toast = { warning: jasmine.createSpy('warning').and.resolveTo() };
        await TestBed.configureTestingModule({
            imports: [HostComponent],
            providers: [provideIonicAngular(), { provide: ToastService, useValue: toast }],
        })
            .overrideComponent(BaseModalComponent, {
                set: { providers: [{ provide: ModalController, useValue: { dismiss: () => Promise.resolve(true) } }] },
            })
            .compileComponents();
        fixture = TestBed.createComponent(HostComponent);
        host = fixture.componentInstance;
        fixture.detectChanges();
        modal = fixture.debugElement.children[0].componentInstance;
    });

    afterEach(() => fixture.destroy());

    it('detecta el formulario del contenido', () => {
        expect(modal.formDirective).toBeTruthy();
        expect(modal.formIncomplete).toBeTrue();
    });

    it('con campos faltantes el botón queda activo (se puede pulsar)', () => {
        expect(modal.buttonDisabled).toBeFalse();
        expect(button().disabled).toBeFalse();
    });

    it('al pulsar con campos faltantes no envía: los marca y avisa', fakeAsync(() => {
        button().click();
        fixture.detectChanges();
        tick();
        expect(host.confirmed).toBe(0);
        expect(modal.submitAttempted).toBeTrue();
        expect(host.form.get('name')!.touched).toBeTrue();
        expect(host.form.get('reason')!.touched).toBeTrue();
        expect(el().querySelector('app-base-modal')!.classList).toContain('submit-attempted');
        expect(toast.warning).toHaveBeenCalledWith('Completa los campos marcados en rojo');
        flush();
    }));

    it('lleva al primer campo que falta y lo enfoca', async () => {
        const nameField = el().querySelector('app-text-input') as HTMLElement;
        // En la app el ion-input se enfoca con su método setFocus(); aquí se simula
        const ionInput = nameField.querySelector('ion-input') as any;
        ionInput.setFocus = jasmine.createSpy('setFocus').and.resolveTo();
        const scroll = spyOn(nameField, 'scrollIntoView');
        button().click();
        fixture.detectChanges();
        await new Promise((resolve) => setTimeout(resolve, 300));
        expect(scroll).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' });
        expect(nameField.classList).toContain('field-attention');
        expect(ionInput.setFocus).toHaveBeenCalled();
        await new Promise((resolve) => setTimeout(resolve, FIELD_ATTENTION_MS));
        expect(nameField.classList).not.toContain('field-attention');
    });

    it('si el primero ya está completo, lleva al siguiente que falta', fakeAsync(() => {
        host.form.patchValue({ name: 'Ana' });
        fixture.detectChanges();
        const reason = el().querySelector('textarea.reason') as HTMLTextAreaElement;
        const scroll = spyOn(reason, 'scrollIntoView');
        button().click();
        fixture.detectChanges();
        tick();
        expect(scroll).toHaveBeenCalled();
        expect(document.activeElement).toBe(reason);
        expect(toast.warning).toHaveBeenCalledWith('Completa el campo marcado en rojo');
        flush();
    }));

    it('marca en rojo los campos que faltan, y el rojo se quita al completarlos', fakeAsync(() => {
        button().click();
        fixture.detectChanges();
        tick();
        const item = el().querySelector('app-text-input ion-item') as HTMLElement;
        const reason = el().querySelector('textarea.reason') as HTMLElement;
        expect(getComputedStyle(item).boxShadow).toContain('235, 68, 90');
        expect(getComputedStyle(reason).boxShadow).toContain('235, 68, 90');

        // Al completarlo deja de coincidir con la regla del borde rojo (el color se va con la transición del campo)
        host.form.patchValue({ name: 'Ana' });
        fixture.detectChanges();
        const redRule = 'app-base-modal.submit-attempted [formcontrolname].ng-invalid.ng-touched ion-item';
        expect(item.matches(redRule)).toBeFalse();
        expect(reason.matches('app-base-modal.submit-attempted textarea[formcontrolname].ng-invalid.ng-touched')).toBeTrue();
        flush();
    }));

    it('antes de intentar enviar no se marca nada en rojo', () => {
        host.form.markAllAsTouched();
        fixture.detectChanges();
        const item = el().querySelector('app-text-input ion-item') as HTMLElement;
        expect(getComputedStyle(item).boxShadow).not.toContain('235, 68, 90');
    });

    it('con el formulario completo, envía', () => {
        host.form.setValue({ name: 'Ana', reason: 'Viaje familiar' });
        fixture.detectChanges();
        button().click();
        expect(host.confirmed).toBe(1);
        expect(toast.warning).not.toHaveBeenCalled();
    });

    it('si está bloqueado por otro motivo (formulario completo), sigue deshabilitado y no envía', () => {
        host.form.setValue({ name: 'Ana', reason: 'Viaje familiar' });
        host.otherReason = true;
        fixture.detectChanges();
        expect(modal.buttonDisabled).toBeTrue();
        modal.confirm();
        expect(host.confirmed).toBe(0);
        expect(toast.warning).not.toHaveBeenCalled();
    });

    it('mientras envía (loading) no hace nada', () => {
        host.loading = true;
        fixture.detectChanges();
        expect(modal.buttonDisabled).toBeTrue();
        modal.confirm();
        expect(host.confirmed).toBe(0);
        expect(toast.warning).not.toHaveBeenCalled();
    });
});

@Component({
    standalone: true,
    imports: [BaseModalComponent],
    template: `<app-base-modal [confirmDisabled]="disabled" (modalConfirm)="confirmed = confirmed + 1"><p>Sin formulario</p></app-base-modal>`,
})
class NoFormHostComponent {
    disabled = true;
    confirmed = 0;
}

describe('BaseModalComponent sin formulario', () => {
    it('se comporta como antes: deshabilitado no envía, habilitado envía', async () => {
        await TestBed.configureTestingModule({
            imports: [NoFormHostComponent],
            providers: [provideIonicAngular(), { provide: ToastService, useValue: { warning: jasmine.createSpy() } }],
        })
            .overrideComponent(BaseModalComponent, { set: { providers: [{ provide: ModalController, useValue: {} }] } })
            .compileComponents();
        const fixture = TestBed.createComponent(NoFormHostComponent);
        fixture.detectChanges();
        const modal: BaseModalComponent = fixture.debugElement.children[0].componentInstance;
        expect(modal.buttonDisabled).toBeTrue();
        modal.confirm();
        expect(fixture.componentInstance.confirmed).toBe(0);
        fixture.componentInstance.disabled = false;
        fixture.detectChanges();
        expect(modal.buttonDisabled).toBeFalse();
        modal.confirm();
        expect(fixture.componentInstance.confirmed).toBe(1);
        fixture.destroy();
    });
});
