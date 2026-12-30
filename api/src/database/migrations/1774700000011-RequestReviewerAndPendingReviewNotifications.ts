import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * - Registra quién aprobó o rechazó cada solicitud y cuándo.
 * - Nuevo tipo de notificación para avisar a los encargados de área.
 */
export class RequestReviewerAndPendingReviewNotifications1774700000011 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "requests" ADD COLUMN IF NOT EXISTS "reviewer_user_id" uuid`);
        await queryRunner.query(`ALTER TABLE "requests" ADD COLUMN IF NOT EXISTS "reviewer_name" character varying(200)`);
        await queryRunner.query(`ALTER TABLE "requests" ADD COLUMN IF NOT EXISTS "reviewed_at" TIMESTAMP`);
        await queryRunner.query(`ALTER TYPE "notifications_type_enum" ADD VALUE IF NOT EXISTS 'REQUEST_PENDING_REVIEW'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "requests" DROP COLUMN IF EXISTS "reviewed_at"`);
        await queryRunner.query(`ALTER TABLE "requests" DROP COLUMN IF EXISTS "reviewer_name"`);
        await queryRunner.query(`ALTER TABLE "requests" DROP COLUMN IF EXISTS "reviewer_user_id"`);
        // Postgres no permite quitar un valor de un enum: REQUEST_PENDING_REVIEW queda definido
    }
}
