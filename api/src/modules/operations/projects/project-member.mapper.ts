import { ProjectMemberType } from './entities/project-member.entity';

/** Miembro tal como lo devuelve ms_sync_project_members y ms_add_project_members. */
export interface RecapProjectMemberRow {
    id: string;
    project_id: string;
    user_id: string;
    email: string;
    firstname: string | null;
    lastname: string | null;
    account_state: string;
    img_url: string | null;
    type: ProjectMemberType;
    active: boolean;
}

/** Campos locales de un miembro a partir de la fila de recapmeeting. */
export function toProjectMemberFields(row: RecapProjectMemberRow, projectId: string) {
    return {
        recapId: Number(row.id),
        projectId,
        recapUserId: Number(row.user_id),
        email: row.email,
        firstName: row.firstname ?? '',
        lastName: row.lastname ?? '',
        photoUrl: row.img_url || null,
        isAccountActive: row.account_state === '1',
        type: row.type,
        isActive: row.active !== false && String(row.active) !== 'false',
    };
}
