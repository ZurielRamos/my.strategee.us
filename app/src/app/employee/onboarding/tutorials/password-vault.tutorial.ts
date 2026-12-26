import { TourContext, TourStep } from '../onboarding-tour.types';

const VAULT_ROUTE = '/employee/password-vault';

// Componentes raíz de cada modal (más precisos que `ion-modal` cuando hay modales apilados).
const VAULT_FORM = 'app-vault-form-modal';
const CREDENTIAL_FORM = 'app-credential-form-modal';
const DETAIL = 'app-credential-detail-modal';
const ACCESS_LOG = 'app-access-log-modal';

// Elementos creados durante la práctica (el modo demo les asigna estos prefijos).
const NEW_FOLDER = '[data-node-id^="demo-new-vault"]';
const NEW_CREDENTIAL = '[data-node-id^="demo-new-cred"]';

type Advance = NonNullable<TourStep['advanceWhen']>;

const whenVisible = (selector: string): Advance =>
    async (ctx, cancelled) => (await ctx.waitUntil(() => ctx.isVisible(selector), cancelled, 600000) ? 'next' : 'stay');

const whenGone = (selector: string): Advance =>
    async (ctx, cancelled) => (await ctx.waitUntil(() => !ctx.isVisible(selector), cancelled, 600000) ? 'next' : 'stay');

const whenRouteIs = (path: string): Advance =>
    async (ctx, cancelled) => (await ctx.waitUntil(() => ctx.currentPath() === path, cancelled, 600000) ? 'next' : 'stay');

/** Avanza cuando el usuario hace clic sobre un elemento que coincida con el selector. */
const whenClicked = (selector: string): Advance =>
    async (ctx, cancelled) => {
        let clicked = false;
        const onClick = (event: Event) => {
            if ((event.target as Element | null)?.closest?.(selector)) clicked = true;
        };
        document.addEventListener('click', onClick, true);
        try {
            return (await ctx.waitUntil(() => clicked, cancelled, 600000)) ? 'next' : 'stay';
        } finally {
            document.removeEventListener('click', onClick, true);
        }
    };

/** Avanza al cerrarse el formulario: al paso siguiente si se guardó, o de vuelta al paso indicado si se canceló. */
const whenFormClosed = (formSelector: string, writeKey: string, retryStepId: string): Advance =>
    async (ctx, cancelled) => {
        const closed = await ctx.waitUntil(() => !ctx.isVisible(formSelector), cancelled, 600000);
        if (!closed) return 'stay';
        return ctx.didWrite(writeKey) ? 'next' : retryStepId;
    };

/**
 * Vigila mientras el formulario está abierto. Si se cierra antes de pulsar "Continuar":
 * - el usuario guardó directamente → salta al paso del resultado (`savedStepId`);
 * - el usuario canceló → vuelve al botón que abre el formulario (`retryStepId`).
 */
const whileFormOpen = (formSelector: string, writeKey: string, savedStepId: string, retryStepId: string): Advance =>
    async (ctx, cancelled) => {
        const closed = await ctx.waitUntil(() => !ctx.isVisible(formSelector), cancelled, 600000);
        if (!closed) return 'stay';
        return ctx.didWrite(writeKey) ? savedStepId : retryStepId;
    };

/** "Continuar" solo avanza si el formulario ya se puede guardar. */
const requireValidForm = (formSelector: string, message: string) => (ctx: TourContext) => {
    if (!ctx.isVisible(`${formSelector} .primary-button:not(.button-disabled)`)) {
        ctx.notify(message);
        return 'stay' as const;
    }
    return undefined;
};

export function passwordVaultTutorial(): TourStep[] {
    return [
        {
            id: 'welcome',
            icon: 'shield-checkmark-outline',
            title: 'Tus credenciales, en un solo lugar',
            description:
                'En el Password Vault organizas contraseñas en carpetas y controlas quién puede verlas. ' +
                'En unos 4 minutos crearás una carpeta y una credencial.' +
                '<br><br><strong>Modo práctica:</strong> usarás datos de ejemplo. Nada de lo que escribas se guarda.',
            nextLabel: 'Comenzar',
            noBack: true
        },
        {
            id: 'nav',
            icon: 'key-outline',
            title: 'Abre el Password Vault',
            description: 'Haz clic en <strong>Password Vault</strong> en el menú lateral.',
            element: '[data-tour="nav-password-vault"]',
            optional: true,
            gate: true,
            autoAdvance: true,
            side: 'right',
            align: 'start',
            advanceWhen: whenRouteIs(VAULT_ROUTE)
        },
        {
            id: 'vault-tree',
            icon: 'folder-open-outline',
            title: 'Carpetas y credenciales',
            description:
                'Todo se organiza en <strong>carpetas</strong>, que pueden tener sub-carpetas. ' +
                'Al hacer clic en una carpeta se abre y muestra sus credenciales. Estas son carpetas de ejemplo.',
            route: VAULT_ROUTE,
            element: '[data-tour="vault-tree"]',
            noBack: true,
            side: 'top',
            align: 'center'
        },
        {
            id: 'new-folder',
            icon: 'folder-outline',
            title: 'Crea tu primera carpeta',
            description: 'Haz clic en <strong>Nueva Carpeta</strong>.',
            element: '[data-tour="vault-new-folder"]',
            gate: true,
            autoAdvance: true,
            side: 'bottom',
            align: 'end',
            advanceWhen: whenVisible(`${VAULT_FORM} form`)
        },
        {
            id: 'practice-folder',
            icon: 'create-outline',
            title: 'Ponle nombre',
            description:
                'Escribe el nombre de la carpeta, por ejemplo <em>Cuentas de Marketing</em>. La descripción es opcional.' +
                '<br>Cuando termines, pulsa <strong>Continuar</strong>.',
            element: `${VAULT_FORM} form`,
            interactive: true,
            noBack: true,
            nextLabel: 'Continuar',
            side: 'bottom',
            onNext: requireValidForm(VAULT_FORM, 'Escribe un nombre para la carpeta.'),
            advanceWhen: whileFormOpen(VAULT_FORM, 'vault', 'folder-created', 'new-folder')
        },
        {
            id: 'folder-visibility',
            icon: 'lock-closed-outline',
            title: 'Tú decides quién la ve',
            description:
                'Aquí defines el acceso: solo tú, todos, o personas, áreas, puestos y empresas concretas. ' +
                'Las credenciales que guardes dentro <strong>heredan</strong> este acceso.',
            element: `${VAULT_FORM} app-visibility-selector`,
            optional: true,
            noBack: true,
            side: 'top',
            nextLabel: 'Entendido'
        },
        {
            id: 'save-folder',
            icon: 'save-outline',
            title: 'Guarda la carpeta',
            description: 'Pulsa <strong>Guardar</strong>. En modo práctica no se crea nada real.',
            element: `${VAULT_FORM} .primary-button`,
            gate: true,
            autoAdvance: true,
            noBack: true,
            side: 'top',
            advanceWhen: whenFormClosed(VAULT_FORM, 'vault', 'new-folder')
        },
        {
            id: 'folder-created',
            icon: 'checkmark-circle-outline',
            title: '¡Carpeta creada!',
            description:
                'A la derecha tiene sus acciones: crear una <strong>sub-carpeta</strong>, agregar una <strong>credencial</strong>, ' +
                '<strong>editar</strong> o <strong>eliminar</strong> (solo si está vacía).',
            element: NEW_FOLDER,
            noBack: true,
            side: 'bottom',
            align: 'center'
        },
        {
            id: 'add-credential',
            icon: 'key-outline',
            title: 'Agrega una credencial',
            description: 'Haz clic en el botón <strong>+</strong> de tu carpeta.',
            element: `${NEW_FOLDER} ion-button[title="Nueva credencial"]`,
            gate: true,
            autoAdvance: true,
            side: 'left',
            advanceWhen: whenVisible(`${CREDENTIAL_FORM} form`)
        },
        {
            id: 'practice-credential',
            icon: 'create-outline',
            title: 'Completa la credencial',
            description:
                'El <strong>título</strong> es obligatorio. Puedes agregar URL, usuario, contraseña y notas. ' +
                'Escribe valores de prueba: esta práctica no guarda nada.' +
                '<br>Cuando termines, pulsa <strong>Continuar</strong>.',
            element: `${CREDENTIAL_FORM} form`,
            interactive: true,
            noBack: true,
            nextLabel: 'Continuar',
            side: 'bottom',
            onNext: requireValidForm(CREDENTIAL_FORM, 'Escribe un título para la credencial.'),
            advanceWhen: whileFormOpen(CREDENTIAL_FORM, 'credential', 'expand-folder', 'add-credential')
        },
        {
            id: 'save-credential',
            icon: 'save-outline',
            title: 'Guarda la credencial',
            description: 'Pulsa <strong>Guardar</strong>. Hereda el acceso de la carpeta.',
            element: `${CREDENTIAL_FORM} .primary-button`,
            gate: true,
            autoAdvance: true,
            noBack: true,
            side: 'top',
            advanceWhen: whenFormClosed(CREDENTIAL_FORM, 'credential', 'add-credential')
        },
        {
            id: 'expand-folder',
            icon: 'folder-open-outline',
            title: 'Abre la carpeta',
            description: 'Haz clic en tu carpeta para ver lo que contiene.',
            element: `${NEW_FOLDER} .node-content`,
            gate: true,
            autoAdvance: true,
            noBack: true,
            side: 'bottom',
            advanceWhen: whenVisible(NEW_CREDENTIAL)
        },
        {
            id: 'open-credential',
            icon: 'key-outline',
            title: 'Abre tu credencial',
            description: 'Haz clic en la credencial para ver su detalle.',
            element: NEW_CREDENTIAL,
            gate: true,
            autoAdvance: true,
            noBack: true,
            side: 'bottom',
            advanceWhen: whenVisible(`${DETAIL} .credential-detail-compact`)
        },
        {
            id: 'reveal-credential',
            icon: 'eye-outline',
            title: 'Revisa tus datos con seguridad',
            description:
                'La contraseña aparece oculta. Usa el <strong>ojo</strong> para verla o el botón de <strong>copiar</strong> ' +
                'para llevarla al portapapeles sin mostrarla.',
            element: `${DETAIL} .credentials-grid`,
            optional: true,
            gate: true,
            autoAdvance: true,
            noBack: true,
            side: 'top',
            advanceWhen: whenClicked(`${DETAIL} .credentials-grid ion-button`)
        },
        {
            id: 'access-log',
            icon: 'time-outline',
            title: 'Controla quién accede',
            description: 'Como dueño de la credencial puedes ver su registro. Haz clic en el <strong>reloj</strong>.',
            element: '[data-tour="credential-log-btn"]',
            optional: true,
            gate: true,
            autoAdvance: true,
            noBack: true,
            side: 'top',
            advanceWhen: whenVisible(ACCESS_LOG)
        },
        {
            id: 'access-log-info',
            icon: 'shield-checkmark-outline',
            title: 'Registro de accesos',
            description:
                'Cada vez que alguien crea, abre o modifica la credencial queda anotado con su nombre y la hora. ' +
                'Así sabes siempre quién ha tenido acceso.',
            element: ACCESS_LOG,
            optional: true,
            noBack: true,
            side: 'left',
            nextLabel: 'Entendido'
        },
        {
            id: 'close-log',
            icon: 'time-outline',
            title: 'Cierra el registro',
            description: 'Haz clic en la <strong>X</strong> para cerrar esta ventana.',
            element: `${ACCESS_LOG} ion-buttons ion-button`,
            optional: true,
            gate: true,
            autoAdvance: true,
            noBack: true,
            side: 'left',
            advanceWhen: whenGone(ACCESS_LOG)
        },
        {
            id: 'close-detail',
            icon: 'key-outline',
            title: 'Cierra la credencial',
            description: 'Haz clic en la <strong>X</strong> para volver a tus carpetas.',
            element: `${DETAIL} ion-buttons ion-button`,
            gate: true,
            autoAdvance: true,
            noBack: true,
            side: 'left',
            advanceWhen: whenGone(DETAIL)
        },
        {
            id: 'done',
            icon: 'trophy-outline',
            title: '¡Ya dominas el Password Vault!',
            description:
                'Recuerda: usa carpetas para ordenar, define bien el acceso y revisa el registro de vez en cuando. ' +
                'Puedes repetir este recorrido desde la card de <strong>Tutoriales</strong> en el dashboard.',
            nextLabel: 'Finalizar',
            noBack: true
        }
    ];
}
