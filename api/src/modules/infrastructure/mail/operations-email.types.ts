/**
 * Correos de Operación (actas, compromisos y miembros de clientes). Mientras dure la transición los
 * envía recapmeeting; estas son las plantillas equivalentes para cuando los envíe My Strategee.
 * Cada plantilla está en src/mail/templates/<template>.hbs. Los campos *Html son HTML del editor de actas:
 * sanitizarlos antes de pasarlos (la plantilla los imprime sin escapar, igual que recapmeeting).
 * Todas reciben `year` para el pie de página.
 */
export enum OperationsEmailTemplate {
    /** esp/contact_finished: al publicar o reenviar un acta, a asistentes, autor y copias. Asunto: "Acta {n} finalizada - {cliente} - {proyecto}". */
    MINUTE_FINISHED = 'operations/minute-finished',
    /** contacs_pending_approved: a cada aprobador al solicitar la calificación. Asunto: "Tienes un acta pendiente por aprobar". */
    MINUTE_APPROVAL_REQUEST = 'operations/minute-approval-request',
    /** esp/contac_approvals: recordatorio diario de actas cuyo plazo para calificar vence hoy. Asunto: "Actas pendientes por aprobar". */
    MINUTE_APPROVALS_REMINDER = 'operations/minute-approvals-reminder',
    /** esp/contac_refuse_after_rate: al autor cuando su acta no aprueba la calificación. Asunto: "Acta rechazada". */
    MINUTE_REJECTED = 'operations/minute-rejected',
    /** request_password_contac: al autor que pide la contraseña de su acta protegida. Asunto: "Contraseña del acta". */
    MINUTE_PASSWORD = 'operations/minute-password',
    /** esp/commitments_pendings: recordatorio programado de compromisos pendientes. Asunto: "Compromisos pendientes". */
    COMMITMENTS_PENDING = 'operations/commitments-pending',
    /** assignation_team: al invitar a alguien como miembro (asistente externo) de un cliente. Asunto: "Asignación de empresa". */
    CLIENT_MEMBER_INVITATION = 'operations/client-member-invitation',
    /** notification_team: al quitar, deshabilitar o volver a habilitar a alguien. Asunto: "Deshabilitación/Habilitación de empresa". */
    COMPANY_ACCESS_NOTIFICATION = 'operations/company-access-notification',
}

interface WithYear {
    year: number;
}

export interface MinuteFinishedContext extends WithYear {
    number: string | number;
    companyName: string;
    client: string;
    project: string;
    /** Fechas ya formateadas para mostrar (recapmeeting usa d-m-Y h:i A). */
    startDate: string;
    endDate: string;
    createdAt: string;
    status: string;
    author: string;
    logoUrl?: string | null;
    /** "Nombre - correo" de cada persona, como en recapmeeting. */
    collaborators: string[];
    externals: string[];
    copies: string[];
    commitments: Array<{ descriptionHtml: string; responsible: string; deliveryDate: string }>;
    descriptionHtml: string;
    images: Array<{ url: string }>;
    documents: Array<{ url: string; name: string }>;
    viewUrl?: string;
    downloadUrl?: string;
}

export interface MinuteApprovalRequestContext extends WithYear {
    approverName?: string;
    requesterName: string;
    number?: string | number;
    client?: string;
    project?: string;
    limitDate?: string;
    detailUrl: string;
    pendingUrl?: string;
}

export interface MinuteApprovalsReminderContext extends WithYear {
    approverName?: string;
    minutes: Array<{ limitDate: string; project: string; client: string }>;
    pendingUrl: string;
}

export interface MinuteRejectedContext extends WithYear {
    authorName?: string;
    number?: string | number;
    client?: string;
    project?: string;
    averageRating?: string | number;
    commentsUrl: string;
}

export interface MinutePasswordContext extends WithYear {
    userName: string;
    password: string;
    number?: string | number;
    client?: string;
    project?: string;
    viewUrl: string;
}

export interface CommitmentsPendingContext extends WithYear {
    userName?: string;
    commitments: Array<{ descriptionHtml: string; deliveryDate: string; minute?: string; actionUrl?: string }>;
    tasksUrl?: string;
}

export interface ClientMemberInvitationContext extends WithYear {
    /** La persona no tenía cuenta: debe activarla (activateUrl). Si ya tenía, se le invita a ingresar (loginUrl). */
    isNewUser: boolean;
    userName?: string;
    inviterName: string;
    companyName: string;
    /** "Asistente externo" o "Colaborador". */
    roleLabel: string;
    clientName?: string;
    activateUrl?: string;
    loginUrl?: string;
}

export interface CompanyAccessNotificationContext extends WithYear {
    /** Habilitado de nuevo. Si no es ninguna de las dos, la persona fue removida. */
    isEnabled?: boolean;
    isDisabled?: boolean;
    userName?: string;
    actorName: string;
    companyName: string;
    clientName?: string;
}
