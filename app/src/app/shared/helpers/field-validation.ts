import { AbstractControl, NgControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import { Injector } from '@angular/core';

/** Mensajes personalizados por tipo de error (ej. `{ required: 'Escribe tu nombre' }`). */
export type ErrorMessages = Record<string, string>;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/;

/** Correo con formato completo: texto@dominio.ext (Validators.email acepta "a@b"). Vacío es válido. */
export const strictEmailValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
    const value = (control.value ?? '').toString().trim();
    return !value || EMAIL_REGEX.test(value) ? null : { email: true };
};

/**
 * Devuelve el mensaje de error, en lenguaje claro, para el primer error del control.
 * Si hay un mensaje personalizado para ese error, tiene prioridad.
 */
export function getErrorMessage(errors: ValidationErrors | null, label: string, custom?: ErrorMessages): string | null {
    if (!errors) return null;
    const key = Object.keys(errors)[0];
    if (custom?.[key]) return custom[key];
    const name = label ? `"${label}"` : 'Este campo';
    switch (key) {
        case 'required':
            return `${name} es obligatorio. Por favor complétalo para continuar.`;
        case 'requiredTrue':
            return 'Debes marcar esta casilla para poder continuar.';
        case 'email':
            return 'El correo no es válido. Debe tener el formato nombre@empresa.com (con @ y un dominio al final).';
        case 'minlength':
            return `${name} debe tener al menos ${errors[key].requiredLength} caracteres. Ahora tiene ${errors[key].actualLength}.`;
        case 'maxlength':
            return `${name} admite máximo ${errors[key].requiredLength} caracteres. Ahora tiene ${errors[key].actualLength}.`;
        case 'pattern':
            return `El formato de ${name} no es válido. Revisa que lo hayas escrito correctamente.`;
        default:
            return `Revisa el valor de ${name}: no es válido.`;
    }
}

/**
 * Obtiene de forma perezosa el NgControl del propio elemento (no se puede inyectar en el
 * constructor porque el componente es el ControlValueAccessor: sería una dependencia circular).
 */
export class ControlResolver {
    private ngControl?: NgControl | null;

    constructor(private injector: Injector) { }

    get control(): AbstractControl | null {
        if (this.ngControl === undefined) {
            this.ngControl = this.injector.get(NgControl, null, { self: true, optional: true });
        }
        return this.ngControl?.control ?? null;
    }
}
