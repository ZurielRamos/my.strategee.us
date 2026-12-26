import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddButtonsToNotificationWhatsappTemplates1774700000009 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "notification_whatsapp_templates" ADD "buttons" json NOT NULL DEFAULT '[]'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "notification_whatsapp_templates" DROP COLUMN "buttons"`);
    }
}
