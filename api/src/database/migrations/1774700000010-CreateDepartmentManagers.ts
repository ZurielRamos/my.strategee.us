import { MigrationInterface, QueryRunner } from 'typeorm';

/** Encargados de cada área: pueden ver y aprobar o rechazar las solicitudes de los empleados del área. */
export class CreateDepartmentManagers1774700000010 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "department_managers" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "department_id" uuid NOT NULL,
                "employee_id" uuid NOT NULL,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_department_managers" PRIMARY KEY ("id"),
                CONSTRAINT "UQ_department_managers_department_employee" UNIQUE ("department_id", "employee_id"),
                CONSTRAINT "FK_department_managers_department" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE CASCADE,
                CONSTRAINT "FK_department_managers_employee" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE
            )
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS "department_managers"`);
    }
}
