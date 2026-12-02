import { MigrationInterface, QueryRunner, Table, TableForeignKey } from 'typeorm';

/** Información de salud del empleado (tipo de sangre, alergias, condiciones, medicamentos). */
export class CreateEmployeeHealthTable1774700000005 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.createTable(
            new Table({
                name: 'employee_health',
                columns: [
                    { name: 'id', type: 'int', isPrimary: true, isGenerated: true, generationStrategy: 'increment' },
                    { name: 'employee_id', type: 'varchar', isUnique: true, isNullable: false },
                    { name: 'blood_type', type: 'varchar', length: '10', isNullable: false },
                    { name: 'allergies', type: 'text', isNullable: false },
                    { name: 'conditions', type: 'text', isNullable: false },
                    { name: 'medications', type: 'text', isNullable: false },
                    { name: 'other_info', type: 'varchar', length: '500', isNullable: false },
                    { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
                    { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP', onUpdate: 'CURRENT_TIMESTAMP' },
                ],
            }),
            true,
        );
        await queryRunner.createForeignKey(
            'employee_health',
            new TableForeignKey({
                columnNames: ['employee_id'],
                referencedColumnNames: ['id'],
                referencedTableName: 'employees',
                onDelete: 'CASCADE',
            }),
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.dropTable('employee_health');
    }
}
