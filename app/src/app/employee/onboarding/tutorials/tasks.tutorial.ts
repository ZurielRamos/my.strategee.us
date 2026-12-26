import { TourContext, TourStep } from '../onboarding-tour.types';

const TASKS_ROUTE = '/employee/tasks';

// Raíz del modal de tarea (`app-base-modal` se puede medir; el host del componente no).
const TASK_FORM = 'app-task-modal app-base-modal';

// Listas del tablero de ejemplo (el id del contenedor de cada lista es `list-<id>`).
const DOING_LIST = '#list-demo-list-doing';
const DONE_LIST = '#list-demo-list-done';

/** Tarjeta creada durante la práctica (el modo demo le asigna este prefijo). */
const NEW_TASK = '[data-task-id^="demo-new-task"]';

type Advance = NonNullable<TourStep['advanceWhen']>;

const whenVisible = (selector: string): Advance =>
    async (ctx, cancelled) => (await ctx.waitUntil(() => ctx.isVisible(selector), cancelled, 600000) ? 'next' : 'stay');

const whenRouteIs = (path: string): Advance =>
    async (ctx, cancelled) => (await ctx.waitUntil(() => ctx.currentPath() === path, cancelled, 600000) ? 'next' : 'stay');

/** Avanza al cerrarse el formulario: al paso siguiente si se guardó, o de vuelta al paso indicado si se canceló. */
const whenFormClosed = (writeKey: string, retryStepId: string): Advance =>
    async (ctx, cancelled) => {
        const closed = await ctx.waitUntil(() => !ctx.isVisible(TASK_FORM), cancelled, 600000);
        if (!closed) return 'stay';
        return ctx.didWrite(writeKey) ? 'next' : retryStepId;
    };

/**
 * Vigila mientras el formulario está abierto. Si se cierra antes de pulsar "Continuar":
 * guardó directamente → `savedStepId`; canceló → `retryStepId`.
 */
const whileFormOpen = (writeKey: string, savedStepId: string, retryStepId: string): Advance =>
    async (ctx, cancelled) => {
        const closed = await ctx.waitUntil(() => !ctx.isVisible(TASK_FORM), cancelled, 600000);
        if (!closed) return 'stay';
        return ctx.didWrite(writeKey) ? savedStepId : retryStepId;
    };

const inList = (list: string) => `${list} ${NEW_TASK}`;

export function tasksTutorial(ctx: TourContext): TourStep[] {
    const dragHint = ctx.isMobile()
        ? '<strong>Mantén presionada</strong> la tarjeta y arrástrala'
        : '<strong>Arrastra</strong> la tarjeta';

    return [
        {
            id: 'welcome',
            icon: 'checkbox-outline',
            title: 'Organiza tu trabajo con tableros',
            description:
                'En Tareas organizas pendientes en tableros con listas, como un tablero Kanban. ' +
                'Todo se sincroniza con tu <strong>Google Tasks</strong>.' +
                '<br><br><strong>Modo práctica:</strong> usarás un tablero de ejemplo. Nada se guarda ni llega a Google Tasks.',
            nextLabel: 'Comenzar',
            noBack: true
        },
        {
            id: 'nav',
            icon: 'checkbox-outline',
            title: 'Abre Tareas',
            description: 'Haz clic en <strong>Tareas</strong> en el menú lateral.',
            element: '[data-tour="nav-tasks"]',
            optional: true,
            gate: true,
            autoAdvance: true,
            side: 'right',
            align: 'start',
            advanceWhen: whenRouteIs(TASKS_ROUTE)
        },
        {
            id: 'boards',
            icon: 'grid-outline',
            title: 'Tus tableros',
            description:
                'Cada pestaña es un tablero. Puedes crear los que necesites, por proyecto o por equipo, y compartirlos. ' +
                '<strong>Recapmeeting</strong> siempre está: reúne los compromisos de las actas donde eres responsable.',
            route: TASKS_ROUTE,
            element: '[data-tour="task-boards"]',
            noBack: true,
            side: 'bottom',
            align: 'start'
        },
        {
            id: 'lists',
            icon: 'albums-outline',
            title: 'Listas: las etapas de tu trabajo',
            description:
                'Las columnas son listas, como <em>Por hacer</em>, <em>En curso</em> y <em>Hechas</em>. ' +
                'Una lista con <strong>doble check</strong> cuenta como terminada: lo que entra ahí queda hecho.',
            element: '.board',
            side: 'top',
            align: 'start'
        },
        {
            id: 'new-task',
            icon: 'add-circle-outline',
            title: 'Crea una tarea',
            description: 'Haz clic en <strong>Nueva tarea</strong>.',
            element: '[data-tour="task-new"]',
            gate: true,
            autoAdvance: true,
            side: 'bottom',
            align: 'end',
            advanceWhen: whenVisible(`${TASK_FORM} form`)
        },
        {
            id: 'practice-task',
            icon: 'create-outline',
            title: 'Describe la tarea',
            description:
                'Escribe el <strong>título</strong> (obligatorio). Puedes agregar una descripción y una fecha límite.' +
                '<br>Cuando termines, pulsa <strong>Continuar</strong>.',
            element: `${TASK_FORM} form`,
            interactive: true,
            noBack: true,
            nextLabel: 'Continuar',
            side: 'bottom',
            onNext: (c: TourContext) => {
                if (!c.isVisible(`${TASK_FORM} .primary-button:not(.button-disabled)`)) {
                    c.notify('Escribe un título para la tarea.');
                    return 'stay';
                }
                return undefined;
            },
            advanceWhen: whileFormOpen('task', 'task-created', 'new-task')
        },
        {
            id: 'save-task',
            icon: 'save-outline',
            title: 'Crea la tarea',
            description: 'Pulsa <strong>Crear tarea</strong>. En modo práctica no se guarda nada real.',
            element: `${TASK_FORM} .primary-button`,
            gate: true,
            autoAdvance: true,
            noBack: true,
            side: 'top',
            advanceWhen: whenFormClosed('task', 'new-task')
        },
        {
            id: 'task-created',
            icon: 'checkmark-circle-outline',
            title: '¡Tarea creada!',
            description:
                'Quedó en la primera lista. Si tiene fecha límite la verás en la tarjeta, en rojo si se vence. ' +
                'Haz clic en una tarjeta cuando quieras editarla o eliminarla.',
            element: NEW_TASK,
            noBack: true,
            side: 'right',
            align: 'start'
        },
        {
            id: 'move-task',
            icon: 'move-outline',
            title: 'Muévela de etapa',
            description: `${dragHint} hasta la lista <strong>En curso</strong>.`,
            element: '.board',
            interactive: true,
            autoAdvance: true,
            noBack: true,
            side: 'top',
            advanceWhen: async (c, cancelled) => {
                const moved = await c.waitUntil(
                    () => c.isVisible(inList(DOING_LIST)) || c.isVisible(inList(DONE_LIST)),
                    cancelled,
                    600000
                );
                if (!moved) return 'stay';
                // Si la llevó directo a Hechas, se omite el paso de marcarla como hecha.
                return c.isVisible(inList(DONE_LIST)) ? 'done-info' : 'next';
            }
        },
        {
            id: 'check-task',
            icon: 'checkmark-done-outline',
            title: 'Márcala como hecha',
            description: 'Haz clic en el <strong>círculo</strong> de la tarjeta: la tarea pasa directo a la lista de hechas.',
            element: `${inList(DOING_LIST)} .task-check`,
            gate: true,
            autoAdvance: true,
            noBack: true,
            side: 'right',
            advanceWhen: whenVisible(inList(DONE_LIST))
        },
        {
            id: 'done-info',
            icon: 'checkmark-done-outline',
            title: 'Terminada, también en Google Tasks',
            description:
                'Todo lo que está en una lista de hechas queda completado en Google Tasks. ' +
                'Para reabrir una tarea, vuelve a pulsar el círculo.',
            element: inList(DONE_LIST),
            noBack: true,
            side: 'left',
            align: 'start'
        },
        {
            id: 'board-settings',
            icon: 'settings-outline',
            title: 'Configura tu tablero',
            description:
                'Desde <strong>Tablero</strong> puedes compartirlo con compañeros o áreas, renombrarlo, agregar listas o eliminarlo. ' +
                'Las listas también se reordenan arrastrándolas.',
            element: '.board-settings',
            optional: true,
            side: 'bottom',
            align: 'end'
        },
        {
            id: 'open-recap',
            icon: 'clipboard-outline',
            title: 'Tus compromisos de actas',
            description: 'Haz clic en la pestaña <strong>Recapmeeting</strong>.',
            element: '.board-tab[data-board-type="recapmeeting"]',
            optional: true,
            gate: true,
            autoAdvance: true,
            noBack: true,
            side: 'bottom',
            advanceWhen: whenVisible('[data-task-id="demo-recap-1"]')
        },
        {
            id: 'recap-info',
            icon: 'clipboard-outline',
            title: 'Llegan solos desde las actas',
            description:
                'Cuando te asignan un compromiso en un acta, aparece aquí con su origen. ' +
                'Su contenido lo define el acta, pero al moverlo a <strong>Hechos</strong> el compromiso también queda terminado en ella.',
            element: '[data-task-id="demo-recap-1"]',
            optional: true,
            noBack: true,
            side: 'right',
            align: 'start'
        },
        {
            id: 'done',
            icon: 'trophy-outline',
            title: '¡Listo para organizarte!',
            description:
                'Crea tableros para tus proyectos y mueve las tareas a medida que avanzas. ' +
                'Puedes repetir este recorrido desde la card de <strong>Tutoriales</strong> en el dashboard.',
            nextLabel: 'Finalizar',
            noBack: true
        }
    ];
}
