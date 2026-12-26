import { MigrationInterface, QueryRunner } from 'typeorm';

/** Integración con Smarter: credenciales y plantilla de WhatsApp por tipo de notificación. */
export class CreateSmarterWhatsappTables1774700000008 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE "smarter_config" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "api_url" character varying NOT NULL,
                "slug" character varying NOT NULL,
                "api_token" character varying NOT NULL,
                "inbox_id" character varying,
                "default_country_code" character varying(5) NOT NULL DEFAULT '57',
                "enabled" boolean NOT NULL DEFAULT false,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_smarter_config" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "notification_whatsapp_templates" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "notification_type" character varying(60) NOT NULL,
                "template_name" character varying(200) NOT NULL,
                "language_code" character varying(20) NOT NULL DEFAULT 'es',
                "variables" json NOT NULL DEFAULT '[]',
                "enabled" boolean NOT NULL DEFAULT true,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_notification_whatsapp_templates_type" UNIQUE ("notification_type"),
                CONSTRAINT "PK_notification_whatsapp_templates" PRIMARY KEY ("id")
            )
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "notification_whatsapp_templates"`);
        await queryRunner.query(`DROP TABLE "smarter_config"`);
    }
}
