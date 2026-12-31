import { MailService } from './mail.service';
import { EmailTemplates } from './enums/email-templates.enum';

describe('MailService.sendNewRequestForReview', () => {
    const setup = () => {
        const sendMail = jest.fn(async () => undefined);
        return { service: new MailService({ sendMail } as any), sendMail };
    };
    beforeEach(() => (process.env.FRONTEND_URL = 'https://my.strategee.us/'));

    it('arma el asunto, el enlace y los datos de la solicitud', async () => {
        const { service, sendMail } = setup();
        await service.sendNewRequestForReview({
            recipient: 'admin@strategee.us', recipientName: 'equipo de administración', requesterName: 'Estefanía Lara',
            requestType: 'GIFTED_DAY_USAGE', requestId: 30, areaName: 'Digital', createdAt: '2026-12-31T13:24:03.703Z',
            details: { startDate: '2026-12-31', endDate: '2026-12-31', days: 0.5, halfDay: true, reason: 'Medio día', balanceAfter: 0 },
            actionPath: '/admin/requests',
        });
        const [mail] = (sendMail.mock.calls[0] as any[]);
        expect(mail.to).toBe('admin@strategee.us');
        expect(mail.subject).toBe('Nueva solicitud de Días Obsequiados - Estefanía Lara');
        expect(mail.template).toBe(EmailTemplates.REQUEST_PENDING_REVIEW);
        expect(mail.context.actionUrl).toBe('https://my.strategee.us/admin/requests');
        expect(mail.context.createdAt).toBe('31 de diciembre de 2026');
        expect(mail.context.details).toEqual([
            { label: 'Fecha de inicio', value: '31/12/2026' },
            { label: 'Fecha de fin', value: '31/12/2026' },
            { label: 'Días', value: 'Medio día (0.5)' },
            { label: 'Motivo', value: 'Medio día' },
        ]);
    });
});
