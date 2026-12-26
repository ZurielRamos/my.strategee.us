/** Utilidades que el servicio del tour expone a los guiones de cada tutorial. */
/** Con qué solicitud se practica según lo que el empleado puede pedir en la plataforma. */
export type PracticeKind = 'vacation' | 'gifted' | 'permission';

export interface TourContext {
    /** Ruta actual sin query params. */
    currentPath(): string;
    /** Espera a que exista un elemento visible que coincida con el selector. */
    waitForVisible(selector: string, timeoutMs?: number): Promise<Element | null>;
    /** Espera a que la condición se cumpla; resuelve false si se cancela el paso o vence el tiempo. */
    waitUntil(condition: () => boolean, cancelled: () => boolean, timeoutMs?: number): Promise<boolean>;
    /** Hace clic en el primer elemento visible que coincida con el selector. */
    click(selector: string): boolean;
    isMobile(): boolean;
    /** true si hay un elemento visible que coincida con el selector. */
    isVisible(selector: string): boolean;
    /** true si el usuario guardó (en modo práctica) la acción identificada con esa clave. */
    didWrite(key: string): boolean;
    /** Muestra un aviso breve al usuario sin salir del tutorial. */
    notify(message: string): void;
    /** Nombre del usuario, o cadena vacía si no se conoce. */
    firstName(): string;
    /** true si el tutorial en curso es obligatorio para seguir usando la plataforma. */
    isMandatory(): boolean;
    /** Tipo de solicitud con el que se practica (vacaciones, días obsequiados o permiso). */
    practiceKind(): PracticeKind;
}

/**
 * Resultado de `advanceWhen`:
 * - 'next': avanza al siguiente paso.
 * - string: salta al paso con ese id.
 * - 'stay': no hace nada (p. ej. el paso fue cancelado).
 */
export type TourOutcome = 'next' | 'stay' | (string & {});

export interface TourStep {
    id: string;
    title: string;
    /** HTML permitido. */
    description: string;
    /** Nombre de ionicon que se muestra en la cabecera de la tarjeta. */
    icon?: string;
    /** Selector CSS del elemento a resaltar. Sin selector, la tarjeta se centra en pantalla. */
    element?: string;
    /** Ruta a la que se navega antes de mostrar el paso. */
    route?: string;
    /** Si el elemento no existe o no es visible (p. ej. menú en móvil), se omite el paso. */
    optional?: boolean;
    side?: 'top' | 'right' | 'bottom' | 'left';
    align?: 'start' | 'center' | 'end';
    nextLabel?: string;
    /** Oculta el botón "Atrás". */
    noBack?: boolean;
    /** Paso que el usuario completa haciendo clic en la interfaz real; desde el paso siguiente no se puede volver aquí. */
    gate?: boolean;
    /** Oculta "Siguiente": el paso avanza solo cuando `advanceWhen` se cumple. */
    autoAdvance?: boolean;
    /** El usuario interactúa con la página (sin oscurecer) y la tarjeta flota en una esquina. */
    interactive?: boolean;
    /** Acción al pulsar "Siguiente". Devolver 'stay' evita avanzar. */
    onNext?: (ctx: TourContext) => Promise<void | 'stay'> | void | 'stay';
    advanceWhen?: (ctx: TourContext, cancelled: () => boolean) => Promise<TourOutcome>;
}

export type TutorialScript = (ctx: TourContext) => TourStep[];
