import { Module } from '@nestjs/common';
import { MailModule } from './mail/mail.module';
import { FirebaseModule } from './firebase/firebase.module';
import { AttachmentsModule } from './attachments/attachments.module';
import { WhatsappModule } from './whatsapp/whatsapp.module';
import { SmarterModule } from './smarter/smarter.module';

@Module({
    imports: [MailModule, FirebaseModule, AttachmentsModule, WhatsappModule, SmarterModule],
    exports: [MailModule, FirebaseModule, AttachmentsModule, WhatsappModule, SmarterModule],
})
export class InfrastructureModule { }
