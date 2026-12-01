import { Module, Global } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MailerModule } from '@nestjs-modules/mailer';
import { HandlebarsAdapter } from '@nestjs-modules/mailer/adapters/handlebars.adapter';
import { join } from 'path';
import { MailService } from './mail.service';

// Las plantillas viven en <raíz de compilación>/mail/templates (src/ en desarrollo, dist/ en producción).
// Se resuelve desde __dirname para no depender de NODE_ENV.
const templateDir = join(__dirname, '..', '..', '..', 'mail', 'templates');

@Global() // Hace que MailService esté disponible en toda la aplicación sin necesidad de importarlo
@Module({
  imports: [
    MailerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        transport: {
          host: config.getOrThrow<string>('SMTP_HOST'),
          port: Number(config.get<string>('SMTP_PORT', '465')),
          // true para el puerto 465, false para otros puertos (como 587)
          secure: config.get<string>('SMTP_SECURE', 'true') === 'true',
          auth: {
            user: config.getOrThrow<string>('SMTP_USER'),
            pass: config.getOrThrow<string>('SMTP_PASSWORD'),
          },
        },
        defaults: {
          from: config.get<string>('MAIL_FROM') ?? config.getOrThrow<string>('SMTP_USER'),
        },
        template: {
          dir: templateDir,
          adapter: new HandlebarsAdapter(),
          options: {
            strict: false,
          },
        },
      }),
    }),
  ],
  providers: [MailService],
  exports: [MailService], // Exportamos para que otros módulos lo utilicen
})
export class MailModule { }