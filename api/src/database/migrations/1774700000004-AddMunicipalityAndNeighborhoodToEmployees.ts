import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

/** Residencia del empleado: la columna address es la dirección; se agregan municipio y barrio. */
export class AddMunicipalityAndNeighborhoodToEmployees1774700000004 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.addColumns('employees', [
            new TableColumn({ name: 'municipality', type: 'varchar', length: '100', isNullable: true }),
            new TableColumn({ name: 'neighborhood', type: 'varchar', length: '100', isNullable: true }),
        ]);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.dropColumn('employees', 'neighborhood');
        await queryRunner.dropColumn('employees', 'municipality');
    }
}
