import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

/** Límite de IDO y beneficios por cargo, aplicados al aprobar una solicitud de registro. */
export class AddIdoLimitAndBenefitsToPositions1774700000006 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.addColumns('positions', [
            new TableColumn({ name: 'ido_limit', type: 'int', default: 90, isNullable: false }),
            new TableColumn({ name: 'benefits', type: 'json', isNullable: true }),
        ]);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.dropColumn('positions', 'benefits');
        await queryRunner.dropColumn('positions', 'ido_limit');
    }
}
