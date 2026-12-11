import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';
import { RiskLevel } from '../enums/risk-level.enum';
import { BenefitType } from '@modules/core/benefits/enums/benefit-type.enum';

@Entity('positions')
export class Position {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column()
    name: string;

    @Column({
        type: 'enum',
        enum: RiskLevel,
    })
    riskLevel: RiskLevel;

    /** Límite de IDO (%) que se asigna al empleado al aprobar su registro con este cargo. */
    @Column({ type: 'int', default: 90 })
    idoLimit: number;

    /** Beneficios (cupo mensual en días) que se asignan al empleado al aprobar su registro. */
    @Column({ type: 'json', nullable: true })
    benefits: { benefitType: BenefitType; monthlyQuota: number }[] | null;
}
