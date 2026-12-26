import { TourContext, TourStep } from '../onboarding-tour.types';

const PROFILE = '/employee/profile';
const MODAL = 'ion-modal';
const SAVE_BUTTON = `${MODAL} .primary-button`;

const modalOpen = () => document.querySelector(MODAL) !== null;

/** Avanza cuando aparece un elemento (p. ej. tras abrir un menú o un formulario). */
const whenVisible = (selector: string): NonNullable<TourStep['advanceWhen']> =>
    async (ctx, cancelled) => (await ctx.waitUntil(() => ctx.isVisible(selector), cancelled, 600000) ? 'next' : 'stay');

/** Avanza cuando el usuario llega a la ruta indicada. */
const whenRouteIs = (path: string): NonNullable<TourStep['advanceWhen']> =>
    async (ctx, cancelled) => (await ctx.waitUntil(() => ctx.currentPath() === path, cancelled, 600000) ? 'next' : 'stay');

/** Avanza al cerrarse el formulario: al paso siguiente si se guardó, o de vuelta al paso indicado si se canceló. */
const whenFormClosed = (writeKey: string, retryStepId: string): NonNullable<TourStep['advanceWhen']> =>
    async (ctx, cancelled) => {
        const closed = await ctx.waitUntil(() => !modalOpen(), cancelled, 600000);
        if (!closed) return 'stay';
        return ctx.didWrite(writeKey) ? 'next' : retryStepId;
    };

/**
 * Vigila mientras el formulario está abierto. Si se cierra antes de pulsar "Continuar":
 * - el usuario guardó directamente → salta al paso del resultado (`savedStepId`);
 * - el usuario canceló → vuelve al botón que abre el formulario (`retryStepId`).
 */
const whileFormOpen = (writeKey: string, savedStepId: string, retryStepId: string): NonNullable<TourStep['advanceWhen']> =>
    async (ctx, cancelled) => {
        const closed = await ctx.waitUntil(() => !modalOpen(), cancelled, 600000);
        if (!closed) return 'stay';
        return ctx.didWrite(writeKey) ? savedStepId : retryStepId;
    };

export function profileTutorial(): TourStep[] {
    // Estado compartido entre los pasos de este recorrido.
    const state = { edited: false };
    const markEdited = (event: Event) => {
        if ((event.target as Element | null)?.closest?.(MODAL)) state.edited = true;
    };

    return [
        {
            id: 'welcome',
            icon: 'sparkles-outline',
            title: 'Mantén tus datos al día',
            description:
                'Tu teléfono, tu dirección y tus contactos de emergencia nos permiten comunicarnos contigo y actuar rápido si ocurre algo.' +
                '<br><br><strong>Modo práctica:</strong> lo que escribas aquí no se guarda y no cambia tu información real.',
            nextLabel: 'Comenzar',
            noBack: true
        },
        {
            id: 'user-menu',
            icon: 'person-circle-outline',
            title: 'Entra a tu perfil',
            description: 'Haz clic en <strong>tu nombre</strong> para abrir el menú de usuario.',
            element: '[data-tour="user-menu"]',
            optional: true,
            gate: true,
            autoAdvance: true,
            side: 'right',
            align: 'end',
            advanceWhen: whenVisible('[data-tour="menu-profile"]')
        },
        {
            id: 'menu-profile',
            icon: 'person-outline',
            title: 'Abre Mi Perfil',
            description: 'Haz clic en <strong>Mi Perfil</strong>.',
            element: '[data-tour="menu-profile"]',
            optional: true,
            gate: true,
            autoAdvance: true,
            side: 'right',
            advanceWhen: whenRouteIs(PROFILE)
        },
        {
            id: 'profile-card',
            icon: 'person-circle-outline',
            title: 'Tu tarjeta de perfil',
            description:
                'Aquí ves tu nombre y tu ubicación. Con el botón de la cámara puedes cambiar tu foto de perfil.',
            route: PROFILE,
            element: '[data-tour="profile-card"]',
            noBack: true,
            side: 'right',
            align: 'start'
        },
        {
            id: 'profile-personal',
            icon: 'document-text-outline',
            title: 'Tu información personal',
            description:
                'Puedes editar tu <strong>teléfono, email personal, dirección, municipio y barrio</strong>. ' +
                'El documento, la fecha de nacimiento y el correo corporativo los gestiona Recursos Humanos.',
            element: '[data-tour="profile-personal"]',
            side: 'right',
            align: 'start'
        },
        {
            id: 'edit-contact',
            icon: 'create-outline',
            title: 'Actualiza tus datos de contacto',
            description: 'Haz clic en el <strong>lápiz</strong> para abrir el formulario de edición.',
            element: '[data-tour="profile-edit-contact"]',
            gate: true,
            autoAdvance: true,
            side: 'left',
            advanceWhen: whenVisible(`${MODAL} form`)
        },
        {
            id: 'practice-contact',
            icon: 'create-outline',
            title: 'Modifica tus datos',
            description:
                'Cambia el teléfono, el email o la dirección. Los campos con <strong>*</strong> son obligatorios.' +
                '<br>Cuando termines, pulsa <strong>Continuar</strong>.',
            element: `${MODAL} form`,
            interactive: true,
            noBack: true,
            nextLabel: 'Continuar',
            side: 'bottom',
            onNext: (ctx: TourContext) => {
                if (!state.edited) {
                    ctx.notify('Modifica al menos un campo para continuar.');
                    return 'stay';
                }
                return undefined;
            },
            advanceWhen: async (ctx, cancelled) => {
                state.edited = false;
                document.addEventListener('input', markEdited, true);
                try {
                    return await whileFormOpen('contact-info', 'contact-logs', 'edit-contact')(ctx, cancelled);
                } finally {
                    document.removeEventListener('input', markEdited, true);
                }
            }
        },
        {
            id: 'save-contact',
            icon: 'save-outline',
            title: 'Guarda los cambios',
            description: 'Pulsa <strong>Guardar Cambios</strong>. En modo práctica no se guarda nada real.',
            element: SAVE_BUTTON,
            gate: true,
            autoAdvance: true,
            noBack: true,
            side: 'top',
            advanceWhen: whenFormClosed('contact-info', 'edit-contact')
        },
        {
            id: 'contact-logs',
            icon: 'time-outline',
            title: 'Todo cambio queda registrado',
            description:
                'Cada modificación se guarda con su fecha y quién la hizo. Haz clic en <strong>Historial de cambios</strong> para verlo.',
            element: '[data-tour="profile-logs"]',
            gate: true,
            autoAdvance: true,
            noBack: true,
            side: 'right',
            advanceWhen: whenVisible('.log-entry')
        },
        {
            id: 'profile-emergency',
            icon: 'alert-circle-outline',
            title: 'Contactos de emergencia',
            description:
                'Son las personas a quienes llamamos si te pasa algo. Te recomendamos tener <strong>al menos uno</strong> siempre actualizado.',
            element: '[data-tour="profile-emergency"]',
            noBack: true,
            side: 'left',
            align: 'start'
        },
        {
            id: 'add-contact',
            icon: 'add-circle-outline',
            title: 'Agrega un contacto',
            description: 'Haz clic en el botón <strong>+</strong> para abrir el formulario.',
            element: '[data-tour="profile-add-contact"]',
            gate: true,
            autoAdvance: true,
            side: 'left',
            advanceWhen: whenVisible(`${MODAL} form`)
        },
        {
            id: 'practice-new-contact',
            icon: 'people-outline',
            title: 'Completa los datos',
            description:
                'Escribe el nombre, el parentesco y el teléfono. El correo es opcional.' +
                '<br>Cuando termines, pulsa <strong>Continuar</strong>.',
            element: `${MODAL} form`,
            interactive: true,
            noBack: true,
            nextLabel: 'Continuar',
            side: 'bottom',
            onNext: (ctx: TourContext) => {
                if (!ctx.isVisible(`${SAVE_BUTTON}:not(.button-disabled)`)) {
                    ctx.notify('Completa nombre, parentesco y teléfono para continuar.');
                    return 'stay';
                }
                return undefined;
            },
            advanceWhen: whileFormOpen('emergency-contact', 'contact-created', 'add-contact')
        },
        {
            id: 'save-new-contact',
            icon: 'save-outline',
            title: 'Agrega el contacto',
            description: 'Pulsa <strong>Agregar Contacto</strong>. En modo práctica no se guarda nada real.',
            element: SAVE_BUTTON,
            gate: true,
            autoAdvance: true,
            noBack: true,
            side: 'top',
            advanceWhen: whenFormClosed('emergency-contact', 'add-contact')
        },
        {
            id: 'contact-created',
            icon: 'checkmark-circle-outline',
            title: '¡Contacto agregado!',
            description:
                'Así queda en tu lista. Cuando ya no aplique, puedes quitarlo con el botón de la papelera.',
            element: '[data-tour="contact-last"]',
            noBack: true,
            side: 'left',
            align: 'center'
        },
        {
            id: 'profile-health',
            icon: 'medkit-outline',
            title: 'Salud y emergencias',
            description:
                'Tu tipo de sangre, alergias, condiciones y medicamentos. Con el lápiz puedes actualizarlos: ' +
                'es la información que el equipo médico necesita en una emergencia.',
            element: '[data-tour="profile-health"] ion-card',
            noBack: true,
            side: 'left',
            align: 'start'
        },
        {
            id: 'done',
            icon: 'trophy-outline',
            title: '¡Tu perfil, al día!',
            description:
                'Revísalo cada vez que cambie tu teléfono, tu dirección o tus contactos. ' +
                'Puedes repetir este recorrido cuando quieras desde la card de <strong>Tutoriales</strong> en el dashboard.',
            nextLabel: 'Finalizar',
            noBack: true
        }
    ];
}
