import { TourStep } from '../onboarding-tour.types';

const REQUESTS = '/employee/requests';
const NEW_REQUEST = '/employee/requests/new';
const MODAL = 'ion-modal';
const VACATION_CARD = '[data-tour="card-vacation"] ion-card';

const modalOpen = () => document.querySelector(MODAL) !== null;

/** Avanza cuando el usuario llega a la ruta indicada (p. ej. al hacer clic en el menú o en un botón). */
const whenRouteIs = (path: string): NonNullable<TourStep['advanceWhen']> =>
    async (ctx, cancelled) => (await ctx.waitUntil(() => ctx.currentPath() === path, cancelled, 600000) ? 'next' : 'stay');

export function requestsTutorial(): TourStep[] {
    return [
        {
            id: 'welcome',
            icon: 'sparkles-outline',
            title: 'Aprende a hacer solicitudes',
            description:
                'En unos 3 minutos verás cómo pedir vacaciones, permisos y beneficios, y cómo seguir cada solicitud.' +
                '<br><br><strong>Modo práctica:</strong> usarás datos de ejemplo. Nada de lo que hagas aquí se envía ni descuenta tu saldo real.',
            nextLabel: 'Comenzar',
            noBack: true
        },
        {
            id: 'nav',
            icon: 'document-text-outline',
            title: 'Todo empieza en Solicitudes',
            description: 'Desde este menú accedes a tu historial y creas nuevas solicitudes.<br><br>Haz clic en <strong>Solicitudes</strong> para entrar.',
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
            description:
                'Vacaciones, permisos por horas, incapacidades, citas médicas, documentos, cumpleaños y tiempo compensado. ' +
                'Todas funcionan igual: eliges la tarjeta, completas el formulario y envías.',
            element: '[data-tour="catalog-others"]',
            side: 'top',
            align: 'center'
        },
        {
            id: 'practice-open',
            icon: 'airplane-outline',
            title: 'Practiquemos con Vacaciones',
            description: 'Haz clic en la tarjeta <strong>Vacaciones</strong> para abrir el formulario.',
            element: VACATION_CARD,
            side: 'bottom',
            align: 'center',
            gate: true,
            autoAdvance: true,
            advanceWhen: async (ctx, cancelled) => {
                const opened = await ctx.waitUntil(modalOpen, cancelled, 600000);
                return opened ? 'next' : 'stay';
            }
        },
        {
            id: 'practice-date',
            icon: 'calendar-outline',
            title: 'Elige tu período',
            description:
                'Toca el campo y selecciona la fecha de inicio y la de fin. Los domingos no cuentan. ' +
                'En esta práctica tienes <strong>15 días</strong> disponibles.',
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
        },
        {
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
        },
        {
            id: 'practice-submit',
            icon: 'paper-plane-outline',
            title: 'Envía la solicitud',
            description: 'Pulsa <strong>Enviar Solicitud</strong>. En modo práctica no se envía nada real.',
            element: `${MODAL} .primary-button`,
            noBack: true,
            autoAdvance: true,
            side: 'top',
            advanceWhen: async (ctx, cancelled) => {
                const closed = await ctx.waitUntil(() => !modalOpen(), cancelled, 600000);
                if (!closed) return 'stay';
                const sent = await ctx.waitUntil(
                    () => ctx.currentPath() === REQUESTS,
                    cancelled,
                    3000
                );
                return sent ? 'next' : 'practice-open';
            }
        },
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
                '<strong>Tutoriales</strong>, en el menú lateral.',
            nextLabel: 'Finalizar',
            noBack: true
        }
    ];
}
