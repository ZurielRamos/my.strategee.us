export type TutorialId = 'requests' | 'profile' | 'password-vault' | 'tasks';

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
    /** Debe completarse para poder navegar por el resto de la plataforma. */
    mandatory?: boolean;
}

export const TUTORIALS: TutorialDefinition[] = [
    {
        id: 'requests',
        title: 'Cómo hacer solicitudes',
        description: 'Solicita vacaciones, permisos y beneficios, y sigue su estado paso a paso. Practicas con datos de ejemplo.',
        icon: 'document-text-outline',
        durationMinutes: 3,
        topics: ['Vacaciones', 'Permisos', 'Beneficios', 'Seguimiento'],
        available: true,
        mandatory: true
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
        description: 'Organiza tus credenciales en carpetas, compártelas con tu equipo y revisa quién accede. Practicas con datos de ejemplo.',
        icon: 'key-outline',
        durationMinutes: 4,
        topics: ['Carpetas', 'Credenciales', 'Accesos'],
        available: true
    },
    {
        id: 'tasks',
        title: 'Organiza tus tareas',
        description: 'Crea tareas en tableros, muévelas entre listas y marca lo terminado. Se sincronizan con Google Tasks. Practicas con datos de ejemplo.',
        icon: 'checkbox-outline',
        durationMinutes: 3,
        topics: ['Tableros', 'Listas', 'Actas'],
        available: true
    }
];
