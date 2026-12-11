/** Cliente de la empresa. Es el mismo cliente de recapmeeting (`recapId`). */
export interface Client {
    id: string;
    recapId: number;
    name: string;
    description: string;
    logoUrl: string | null;
    isActive: boolean;
    createdAt: string;
    updatedAt: string;
}

export type ClientStatusFilter = 'all' | 'active' | 'inactive';

export interface ClientsPage {
    items: Client[];
    total: number;
    page: number;
    limit: number;
}

export interface ClientFormValue {
    name: string;
    description: string;
    isActive?: boolean;
}

export type ClientMemberStatus = 'active' | 'pending' | 'disabled';

/** Asistente externo del cliente (el mismo que en Recapmeeting). */
export interface ClientMember {
    id: string;
    recapId: number;
    clientId: string;
    email: string;
    /** Nombre completo; vacío hasta que la persona activa su cuenta. */
    name: string;
    phone: string | null;
    photoUrl: string | null;
    status: ClientMemberStatus;
    isLicenseExpired: boolean;
    createdAt: string;
}

export interface SyncResult {
    created: number;
    updated: number;
    removed: number;
    members: { created: number; updated: number; removed: number };
}
