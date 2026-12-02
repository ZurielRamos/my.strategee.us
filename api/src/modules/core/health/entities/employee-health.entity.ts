import { Employee } from '@modules/core/employees/entities/employee.entity';
import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    OneToOne,
    JoinColumn,
    CreateDateColumn,
    UpdateDateColumn,
} from 'typeorm';
import { BloodType } from '../enums/blood-type.enum';

/** Elemento de una lista de salud. `detail` es la reacción (alergias) o la dosis (medicamentos). */
export interface HealthItem {
    name: string;
    detail?: string | null;
}

/**
 * Información de salud del empleado para atender emergencias (datos sensibles).
 * Si no tiene nada que reportar, las listas llevan un único elemento "Ninguna".
 */
@Entity('employee_health')
export class EmployeeHealth {
    @PrimaryGeneratedColumn()
    id: number;

    @Column({ name: 'employee_id', unique: true })
    employeeId: string;

    @OneToOne(() => Employee, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'employee_id' })
    employee: Employee;

    @Column({ name: 'blood_type', type: 'varchar', length: 10 })
    bloodType: BloodType;

    @Column({ type: 'simple-json' })
    allergies: HealthItem[];

    @Column({ type: 'simple-json' })
    conditions: HealthItem[];

    @Column({ type: 'simple-json' })
    medications: HealthItem[];

    /** Otra información importante en una emergencia. */
    @Column({ name: 'other_info', type: 'varchar', length: 500 })
    otherInfo: string;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}
