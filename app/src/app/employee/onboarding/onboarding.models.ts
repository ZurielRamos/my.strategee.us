export type TutorialId = 'requests' | 'profile' | 'password-vault' | 'calendar' | 'trainings';

export type TutorialStatus = 'PENDING' | 'COMPLETED' | 'SKIPPED';

/** Progreso persistido en el backend: un registro por tutorial finalizado u omitido. */
export interface TutorialProgressEntry {
    status: Exclude<TutorialStatus, 'PENDING'>;
    updatedAt: string;
    /** Primera finalización; no cambia al repetir el tutorial. */
    completedAt?: string;
}

export type OnboardingProgressMap = Partial<Record<TutorialId, TutorialProgressEntry>>;

export interface TutorialDefinition {
    id: TutorialId;
    title: string;
    description: string;
    /** Nombre de ionicon. */
    icon: string;
    durationMinutes: number;
    /** Lo que el usuario aprende; se muestra como chips en la tarjeta. */
    topics: string[];
    /** false = se muestra como "Próximamente". */
    available: boolean;
}

export const TUTORIALS: TutorialDefinition[] = [
    {
        id: 'requests',
        title: 'Cómo hacer solicitudes',
        description: 'Solicita vacaciones, permisos y beneficios, y sigue su estado paso a paso. Practicas con datos de ejemplo.',
        icon: 'document-text-outline',
        durationMinutes: 3,
        topics: ['Vacaciones', 'Permisos', 'Beneficios', 'Seguimiento'],
        available: true
    },
    {
        id: 'profile',
        title: 'Actualizar mis datos',
        description: 'Actualiza tus datos de contacto y agrega contactos de emergencia. Practicas con datos de ejemplo.',
        icon: 'person-circle-outline',
        durationMinutes: 3,
        topics: ['Datos de contacto', 'Contactos de emergencia', 'Salud'],
        available: true
    },
    {
        id: 'password-vault',
        title: 'Baúl de contraseñas',
        description: 'Guarda y comparte credenciales de forma segura con tu equipo.',
        icon: 'key-outline',
        durationMinutes: 2,
        topics: ['Seguridad', 'Credenciales'],
        available: false
    },
    {
        id: 'calendar',
        title: 'Calendario',
        description: 'Consulta eventos, ausencias y fechas importantes del equipo.',
        icon: 'calendar-outline',
        durationMinutes: 2,
        topics: ['Eventos', 'Ausencias'],
        available: false
    },
    {
        id: 'trainings',
        title: 'Capacitaciones',
        description: 'Completa tus capacitaciones y lleva el control de tu avance.',
        icon: 'school-outline',
        durationMinutes: 2,
        topics: ['Cursos', 'Avance'],
        available: false
    }
];
