import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

/** Progreso de los tutoriales de onboarding por usuario (un registro por tutorial). */
export class AddOnboardingProgressToUsers1774700000007 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.addColumn(
            'users',
            new TableColumn({ name: 'onboarding_progress', type: 'json', isNullable: true }),
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.dropColumn('users', 'onboarding_progress');
    }
}
