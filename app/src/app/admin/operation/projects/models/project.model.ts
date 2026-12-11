import { Client } from '../../clients/models/client.model';

/** Proyecto de un cliente. Es el mismo proyecto de Recapmeeting (`recapId`). */
export interface Project {
    id: string;
    recapId: number;
    clientId: string;
    client: Client;
    name: string;
    description: string;
    /** Número con el que empieza la numeración de sus actas. */
    startNumber: number;
    /** Actas del proyecto; si tiene alguna, el número inicial ya no se puede cambiar. */
    minutesCount: number;
    logoUrl: string | null;
    isActive: boolean;
    /** Correos en copia de cada acta, separados por coma. */
    emailCopies: string | null;
    recapUserId: number | null;
}

export type ProjectStatusFilter = 'all' | 'active' | 'inactive';

export interface ProjectsPage {
    items: Project[];
    total: number;
    page: number;
    limit: number;
}

export interface ProjectFormValue {
    clientId: string;
    name: string;
    description: string;
    startNumber?: number;
    emailCopies: string[];
    isActive?: boolean;
}

export type ProjectMemberType = 'collaborator' | 'external' | 'other';

/** Usuario con acceso a las actas del proyecto. */
export interface ProjectMember {
    id: string;
    recapUserId: number;
    email: string;
    name: string;
    photoUrl: string | null;
    type: ProjectMemberType;
    /** false si está deshabilitado o con licencia vencida en la empresa. */
    isActive: boolean;
    isAccountActive: boolean;
    /** El creador siempre tiene acceso y no se puede quitar. */
    isCreator: boolean;
}

/** Usuario que se puede agregar: colaborador de la empresa o externo del cliente del proyecto. */
export interface ProjectMemberCandidate {
    recapUserId: number;
    email: string;
    name: string;
    type: 'collaborator' | 'external';
    isAccountActive: boolean;
}

export const MEMBER_TYPE_LABELS: Record<ProjectMemberType, string> = {
    collaborator: 'Colaborador',
    external: 'Externo del cliente',
    other: 'Ya no está en la empresa'
};
