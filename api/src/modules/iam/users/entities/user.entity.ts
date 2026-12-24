import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    OneToOne,
    OneToMany,
} from 'typeorm';
import { Exclude } from 'class-transformer';
import { Role } from '../../authorization/enums/role.enum';
import { Employee } from '@modules/core/employees/entities/employee.entity';
import { Session } from '../../authentication/entities/session.entity';

export type OnboardingTutorialStatus = 'COMPLETED' | 'SKIPPED';

export interface OnboardingTutorialProgress {
    status: OnboardingTutorialStatus;
    updatedAt: string;
    /** Primera vez que se completó; no cambia si el usuario repite el tutorial. */
    completedAt?: string;
}

@Entity('users')
export class User {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ unique: true })
    email: string;

    @Column()
    @Exclude()
    password: string;

    @Column({ type: 'json' })
    roles: Role[];

    @Column({ default: true })
    isActive: boolean;

    /** Progreso de tutoriales: { [tutorialId]: { status, completedAt?, skippedAt? } } */
    @Column({ type: 'json', nullable: true })
    onboardingProgress: Record<string, OnboardingTutorialProgress> | null;

    @Column({ type: 'uuid', nullable: true })
    employeeId: string | null;

    @OneToOne(() => Employee, (employee) => employee.user, { nullable: true })
    employee: Employee | null;

    @OneToMany(() => Session, (session) => session.user, { cascade: true })
    sessions: Session[];

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
