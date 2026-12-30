import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, CreateDateColumn, Unique } from 'typeorm';
import { Department } from './department.entity';
import { Employee } from '@modules/core/employees/entities/employee.entity';

/** Empleado encargado de un área: puede ver y aprobar o rechazar las solicitudes de los empleados del área. */
@Entity('department_managers')
@Unique('UQ_department_managers_department_employee', ['departmentId', 'employeeId'])
export class DepartmentManager {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ type: 'uuid', name: 'department_id' })
    departmentId: string;

    @ManyToOne(() => Department, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'department_id' })
    department: Department;

    @Column({ type: 'uuid', name: 'employee_id' })
    employeeId: string;

    @ManyToOne(() => Employee, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'employee_id' })
    employee: Employee;

    @CreateDateColumn()
    createdAt: Date;
}
