import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';
import * as Handlebars from 'handlebars';
import {
    ClientMemberInvitationContext, CommitmentsPendingContext, CompanyAccessNotificationContext, MinuteApprovalRequestContext,
    MinuteApprovalsReminderContext, MinuteFinishedContext, MinutePasswordContext, MinuteRejectedContext, OperationsEmailTemplate,
} from './operations-email.types';

const TEMPLATES_DIR = join(__dirname, '..', '..', '..', 'mail', 'templates');
/** Igual que MailModule: HandlebarsAdapter sin helpers y strict: false. */
const render = (template: OperationsEmailTemplate, context: object) =>
    Handlebars.compile(readFileSync(join(TEMPLATES_DIR, `${template}.hbs`), 'utf8'), { strict: false })(context);

const year = 2026;
const samples: Array<[OperationsEmailTemplate, object, string[]]> = [
    [OperationsEmailTemplate.MINUTE_FINISHED, {
        year, number: 8, companyName: 'Strategee', client: 'AgroGo <script>', project: 'Digital Marketing',
        startDate: '03-12-2026 07:10 AM', endDate: '03-12-2026 08:00 AM', createdAt: '03-12-2026 08:05 AM', status: 'Finalizada',
        author: 'Diego Flórez', logoUrl: 'https://example.com/logo.png',
        collaborators: ['Johan Diaz - johandiaz@strategee.us'], externals: [], copies: ['control@strategee.us'],
        commitments: [{ descriptionHtml: '<p>Enviar <b>informe</b></p>', responsible: 'Johan Diaz', deliveryDate: '20-12-2026' }],
        descriptionHtml: '<p>Se da inicio a la reunión</p>', images: [], documents: [{ url: 'https://example.com/a.pdf', name: 'Acta.pdf' }],
        viewUrl: 'https://my.strategee.us/minutes/3427', downloadUrl: 'https://my.strategee.us/minutes/3427/pdf',
    } satisfies MinuteFinishedContext, ['Acta 8 finalizada', 'AgroGo &lt;script&gt;', '<b>informe</b>', 'No hay asistentes externos agregados al acta.', 'No hay imágenes en el acta.', 'Acta.pdf', 'Descargar PDF']],
    [OperationsEmailTemplate.MINUTE_APPROVAL_REQUEST, {
        year, approverName: 'Ana', requesterName: 'Mateo Arjona', number: 3, client: 'AgroGo', project: 'Marketing', limitDate: '10-12-2026',
        detailUrl: 'https://my.strategee.us/minutes/1/approve', pendingUrl: 'https://my.strategee.us/minutes/approvals',
    } satisfies MinuteApprovalRequestContext, ['Tienes un acta pendiente por aprobar', 'Mateo Arjona', '10-12-2026', 'Ver y calificar el acta']],
    [OperationsEmailTemplate.MINUTE_APPROVALS_REMINDER, {
        year, minutes: [{ limitDate: '07-12-2026', project: 'Marketing', client: 'AgroGo' }], pendingUrl: 'https://my.strategee.us/minutes/approvals',
    } satisfies MinuteApprovalsReminderContext, ['¡Tienes actas pendientes por aprobar!', '07-12-2026', 'Ver actas pendientes']],
    [OperationsEmailTemplate.MINUTE_REJECTED, {
        year, authorName: 'Mateo', number: 3, client: 'AgroGo', project: 'Marketing', commentsUrl: 'https://my.strategee.us/minutes/1/comments',
    } satisfies MinuteRejectedContext, ['La siguiente acta fue rechazada', 'Tu acta fue rechazada', 'Ver observaciones']],
    [OperationsEmailTemplate.MINUTE_PASSWORD, {
        year, userName: 'Mateo', password: '1234', viewUrl: 'https://my.strategee.us/minutes/55',
    } satisfies MinutePasswordContext, ['Has solicitado la contraseña del acta.', '1234']],
    [OperationsEmailTemplate.COMMITMENTS_PENDING, {
        year, userName: 'Johan', commitments: [{ descriptionHtml: '<p>Llamar al cliente</p>', deliveryDate: '20-12-2026', minute: 'Acta 8 · AgroGo', actionUrl: 'https://my.strategee.us/tasks/1' }],
        tasksUrl: 'https://my.strategee.us/tasks',
    } satisfies CommitmentsPendingContext, ['Tienes compromisos pendientes por realizar', '<p>Llamar al cliente</p>', 'Marcar como realizado']],
    [OperationsEmailTemplate.CLIENT_MEMBER_INVITATION, {
        year, isNewUser: true, inviterName: 'Mateo Arjona', companyName: 'Strategee', roleLabel: 'Asistente externo', clientName: 'AgroGo',
        activateUrl: 'https://my.strategee.us/auth/activate?token=x',
    } satisfies ClientMemberInvitationContext, ['te ha registrado y te ha añadido', 'Asistente externo', 'del cliente <strong>AgroGo</strong>', 'Activar cuenta']],
    [OperationsEmailTemplate.COMPANY_ACCESS_NOTIFICATION, {
        year, actorName: 'Mateo Arjona', companyName: 'Strategee', userName: 'Ana', clientName: 'AgroGo',
    } satisfies CompanyAccessNotificationContext, ['Deshabilitación de empresa', 'te ha removido de su empresa', '(cliente AgroGo)']],
];

describe('Plantillas de correo de Operación', () => {
    it.each(samples)('%s se renderiza con todos sus datos', (template, context, expected) => {
        const html = render(template, context);
        for (const text of expected) expect(html).toContain(text);
        expect(html).not.toMatch(/\{\{|\}\}/);
        expect(html).toContain('© 2026 My Strategee');
        // Vista previa para revisarlas en un navegador (no forma parte del resultado de la prueba).
        mkdirSync('/tmp/email-previews', { recursive: true });
        writeFileSync(`/tmp/email-previews/${template.replace('operations/', '')}.html`, html);
    });

    it('invitación a alguien que ya tiene cuenta: lo invita a ingresar, no a activar', () => {
        const html = render(OperationsEmailTemplate.CLIENT_MEMBER_INVITATION, {
            year, isNewUser: false, userName: 'Ana', inviterName: 'Mateo', companyName: 'Strategee', roleLabel: 'Colaborador', loginUrl: 'https://my.strategee.us/auth/login',
        } satisfies ClientMemberInvitationContext);
        expect(html).toContain('Ingresar');
        expect(html).not.toContain('Activar cuenta');
        expect(html).not.toContain('te ha registrado');
    });

    it('cambio de acceso: habilitado y deshabilitado', () => {
        const base = { year, actorName: 'Mateo', companyName: 'Strategee' };
        expect(render(OperationsEmailTemplate.COMPANY_ACCESS_NOTIFICATION, { ...base, isEnabled: true })).toContain('te ha habilitado nuevamente');
        const disabled = render(OperationsEmailTemplate.COMPANY_ACCESS_NOTIFICATION, { ...base, isDisabled: true });
        expect(disabled).toContain('te ha deshabilitado de su empresa');
        expect(disabled).not.toContain('removido');
    });

    it('cada plantilla del enum existe', () => {
        for (const template of Object.values(OperationsEmailTemplate)) {
            expect(() => readFileSync(join(TEMPLATES_DIR, `${template}.hbs`))).not.toThrow();
        }
    });
});
