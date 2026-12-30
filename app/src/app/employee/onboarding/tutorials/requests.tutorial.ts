import { PracticeKind, TourContext, TourStep } from '../onboarding-tour.types';

const REQUESTS = '/employee/requests';
const NEW_REQUEST = '/employee/requests/new';
const MODAL = 'ion-modal';

type Advance = NonNullable<TourStep['advanceWhen']>;

const modalOpen = () => document.querySelector(MODAL) !== null;

/** Avanza cuando el usuario llega a la ruta indicada (p. ej. al hacer clic en el menú o en un botón). */
const whenRouteIs = (path: string): Advance =>
    async (ctx, cancelled) => (await ctx.waitUntil(() => ctx.currentPath() === path, cancelled, 600000) ? 'next' : 'stay');

/**
 * Espera a que se cierre el formulario de la práctica. Si la solicitud se envió (el usuario quedó en el
 * historial) sigue en el resultado; si canceló, vuelve a la tarjeta que abre el formulario.
 */
const afterFormClosed: Advance = async (ctx, cancelled) => {
    const closed = await ctx.waitUntil(() => !modalOpen(), cancelled, 600000);
    if (!closed) return 'stay';
    const sent = await ctx.waitUntil(() => ctx.currentPath() === REQUESTS, cancelled, 3000);
    return sent ? 'result' : 'practice-open';
};

/** La solicitud con la que se practica depende de lo que el empleado puede pedir según su contrato. */
const PRACTICE: Record<PracticeKind, { cardId: string; icon: string; cardName: string }> = {
    vacation: { cardId: 'vacation', icon: 'airplane-outline', cardName: 'Vacaciones' },
    gifted: { cardId: 'gifted-day-usage', icon: 'gift-outline', cardName: 'Días Obsequiados' },
    permission: { cardId: 'permission', icon: 'time-outline', cardName: 'Permiso Ordinario' }
};

function welcomeStep(ctx: TourContext): Pick<TourStep, 'title' | 'description'> {
    const practiceNote =
        '<strong>Modo práctica:</strong> usarás datos de ejemplo. Nada de lo que hagas aquí se envía ni descuenta tu saldo real.';
    const examples: Record<PracticeKind, string> = {
        vacation: 'vacaciones, permisos y beneficios',
        gifted: 'días obsequiados, permisos y beneficios',
        permission: 'permisos y beneficios'
    };
    const what = examples[ctx.practiceKind()];

    if (!ctx.isMandatory()) {
        return {
            title: 'Aprende a hacer solicitudes',
            description: `En unos 3 minutos verás cómo pedir ${what}, y cómo seguir cada solicitud.<br><br>${practiceNote}`
        };
    }

    const name = ctx.firstName();
    return {
        title: name ? `¡Bienvenido a Strategee, ${name}!` : '¡Bienvenido a Strategee!',
        description:
            `Antes de explorar la plataforma, te mostramos en unos 3 minutos cómo pedir ${what}, y cómo seguir cada solicitud.` +
            '<br><br>Este recorrido es <strong>obligatorio</strong>: al terminarlo se desbloquea el resto de la plataforma.' +
            `<br><br>${practiceNote}`
    };
}

function catalogOthersDescription(kind: PracticeKind): string {
    const types = 'permisos por horas, incapacidades, citas médicas, documentos, cumpleaños y tiempo compensado';
    const how = 'Todas funcionan igual: eliges la tarjeta, completas el formulario y envías.';
    switch (kind) {
        case 'vacation':
            return `Vacaciones, ${types}. ${how}`;
        case 'gifted':
            return `Días obsequiados, ${types}. Como tu contrato es por prestación de servicios, en lugar de vacaciones disfrutas tus días obsequiados. ${how}`;
        default:
            return `${types[0].toUpperCase()}${types.slice(1)}. ${how}`;
    }
}

/** Paso en el que el usuario abre el formulario haciendo clic en la tarjeta de la práctica. */
function openStep(kind: PracticeKind): TourStep {
    const { cardId, icon, cardName } = PRACTICE[kind];
    return {
        id: 'practice-open',
        icon,
        title: `Practiquemos con ${cardName}`,
        description: `Haz clic en la tarjeta <strong>${cardName}</strong> para abrir el formulario.`,
        element: `[data-tour="card-${cardId}"] ion-card`,
        side: 'bottom',
        align: 'center',
        gate: true,
        autoAdvance: true,
        advanceWhen: async (ctx, cancelled) => (await ctx.waitUntil(modalOpen, cancelled, 600000) ? 'next' : 'stay')
    };
}

/** Elegir fechas: igual para vacaciones y días obsequiados (ambos formularios tienen el mismo selector y resumen). */
function dateStep(availableDays: number): TourStep {
    return {
        id: 'practice-date',
        icon: 'calendar-outline',
        title: 'Elige tu período',
        description:
            'Toca el campo y selecciona la fecha de inicio y la de fin. Los domingos no cuentan. ' +
            `En esta práctica tienes <strong>${availableDays} días</strong> disponibles.`,
        element: `${MODAL} app-date-input`,
        interactive: true,
        autoAdvance: true,
        noBack: true,
        side: 'bottom',
        advanceWhen: async (ctx, cancelled) => {
            const done = await ctx.waitUntil(
                () => !modalOpen() || document.querySelector(`${MODAL} .selection-summary`) !== null,
                cancelled,
                600000
            );
            if (!done) return 'stay';
            return modalOpen() ? 'next' : 'practice-open';
        }
    };
}

const summaryStep: TourStep = {
    id: 'practice-summary',
    icon: 'calculator-outline',
    title: 'Revisa el resumen',
    description:
        'Antes de enviar ves los <strong>días hábiles</strong> que consumirá la solicitud y el <strong>saldo restante</strong>. ' +
        'Si te pasas del saldo, el sistema te lo avisa.',
    element: `${MODAL} .selection-summary`,
    noBack: true,
    side: 'top',
    nextLabel: 'Entendido'
};

/** "Continuar" solo avanza si el formulario ya se puede enviar. */
const requireReadyToSend = (message: string) => (ctx: TourContext) => {
    if (!ctx.isVisible(`${MODAL} .primary-button:not(.button-disabled)`)) {
        ctx.notify(message);
        return 'stay' as const;
    }
    return undefined;
};

const submitStep: TourStep = {
    id: 'practice-submit',
    icon: 'paper-plane-outline',
    title: 'Envía la solicitud',
    description: 'Pulsa <strong>Enviar Solicitud</strong>. En modo práctica no se envía nada real.',
    element: `${MODAL} .primary-button`,
    noBack: true,
    autoAdvance: true,
    side: 'top',
    advanceWhen: afterFormClosed
};

/** Pasos de práctica según el tipo de solicitud que el empleado puede hacer. */
function practiceSteps(kind: PracticeKind): TourStep[] {
    if (kind === 'vacation') {
        return [openStep(kind), dateStep(15), summaryStep, submitStep];
    }

    if (kind === 'gifted') {
        return [
            openStep(kind),
            dateStep(2),
            summaryStep,
            {
                id: 'practice-reason',
                icon: 'chatbox-outline',
                title: 'Cuéntanos el motivo',
                description:
                    'Escribe brevemente para qué usarás tus días (mínimo 5 caracteres).' +
                    '<br>Cuando termines, pulsa <strong>Continuar</strong>.',
                element: `${MODAL} .form-group`,
                interactive: true,
                noBack: true,
                nextLabel: 'Continuar',
                side: 'top',
                onNext: requireReadyToSend('Escribe el motivo de tu solicitud.'),
                advanceWhen: afterFormClosed
            },
            submitStep
        ];
    }

    return [
        openStep(kind),
        {
            id: 'practice-form',
            icon: 'create-outline',
            title: 'Completa el formulario',
            description:
                'Confirma tus compromisos, elige las fechas y las horas, y explica el motivo y cómo repondrás el tiempo. ' +
                'Los campos con <strong>*</strong> son obligatorios.' +
                '<br>Cuando termines, pulsa <strong>Continuar</strong>.',
            element: `${MODAL} form`,
            interactive: true,
            noBack: true,
            nextLabel: 'Continuar',
            side: 'bottom',
            onNext: requireReadyToSend('Completa todos los campos obligatorios para continuar.'),
            advanceWhen: afterFormClosed
        },
        submitStep
    ];
}

export function requestsTutorial(ctx: TourContext): TourStep[] {
    const kind = ctx.practiceKind();

    return [
        {
            id: 'welcome',
            icon: 'sparkles-outline',
            ...welcomeStep(ctx),
            nextLabel: 'Comenzar',
            noBack: true
        },
        {
            id: 'nav',
            icon: 'document-text-outline',
            title: 'Todo empieza en Mis Solicitudes',
            description: 'Desde este menú accedes a tu historial y creas nuevas solicitudes.<br><br>Haz clic en <strong>Mis Solicitudes</strong> para entrar.',
            element: '[data-tour="nav-requests"]',
            optional: true,
            gate: true,
            autoAdvance: true,
            side: 'right',
            align: 'start',
            advanceWhen: whenRouteIs(REQUESTS)
        },
        {
            id: 'requests-list',
            icon: 'time-outline',
            title: 'Tu historial de solicitudes',
            description:
                'Cada solicitud muestra su tipo, fechas y estado:' +
                '<ul class="tour-list">' +
                '<li><span class="tour-dot pending"></span><strong>Pendiente:</strong> en espera de respuesta.</li>' +
                '<li><span class="tour-dot approved"></span><strong>Aprobada:</strong> ya puedes contar con ello.</li>' +
                '<li><span class="tour-dot rejected"></span><strong>Rechazada:</strong> verás el motivo del revisor.</li>' +
                '</ul>',
            route: REQUESTS,
            element: '[data-tour="requests-list"]',
            side: 'top',
            align: 'center'
        },
        {
            id: 'requests-filters',
            icon: 'filter-outline',
            title: 'Encuentra lo que buscas',
            description: 'Filtra por tipo o estado y ordena por fecha para ubicar cualquier solicitud rápidamente.',
            element: '[data-tour="requests-filters"]',
            side: 'bottom',
            align: 'center'
        },
        {
            id: 'requests-new',
            icon: 'add-circle-outline',
            title: 'Crear una solicitud nueva',
            description: 'Este botón abre el catálogo con todo lo que puedes solicitar.<br><br>Haz clic en <strong>Nueva Solicitud</strong>.',
            element: '[data-tour="requests-new-btn"]',
            side: 'bottom',
            align: 'end',
            gate: true,
            autoAdvance: true,
            advanceWhen: whenRouteIs(NEW_REQUEST)
        },
        {
            id: 'catalog-benefits',
            icon: 'gift-outline',
            title: 'Tus beneficios',
            description:
                'Aquí aparecen los beneficios asignados a tu cargo, como Home Office o Workcation, con los días que te quedan en el mes. ' +
                'Si una tarjeta aparece en gris, ya usaste su cupo.',
            route: NEW_REQUEST,
            element: '[data-tour="catalog-benefits"]',
            optional: true,
            side: 'bottom',
            align: 'start'
        },
        {
            id: 'catalog-others',
            icon: 'albums-outline',
            title: 'Otros tipos de solicitud',
            description: catalogOthersDescription(kind),
            element: '[data-tour="catalog-others"]',
            side: 'top',
            align: 'center'
        },
        ...practiceSteps(kind),
        {
            id: 'result',
            icon: 'checkmark-circle-outline',
            title: '¡Solicitud enviada!',
            description:
                'Así queda tu solicitud: en estado <strong>Pendiente</strong> hasta que tu líder la revise. ' +
                'Puedes verla aquí en cualquier momento.',
            route: REQUESTS,
            element: '[data-tour="request-first"]',
            noBack: true,
            side: 'bottom',
            align: 'center'
        },
        {
            id: 'notifications',
            icon: 'notifications-outline',
            title: 'Te avisamos de la respuesta',
            description: 'Cuando tu solicitud sea aprobada o rechazada recibirás una notificación aquí.',
            element: '.notification-btn',
            optional: true,
            noBack: true,
            side: 'bottom',
            align: 'end'
        },
        {
            id: 'done',
            icon: 'trophy-outline',
            title: '¡Listo, ya sabes solicitar!',
            description:
                'Los demás tipos de solicitud siguen el mismo camino. Puedes repetir este recorrido cuando quieras desde ' +
                'la card de <strong>Tutoriales</strong> en el dashboard.',
            nextLabel: 'Finalizar',
            noBack: true
        }
    ];
}
