import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Minute } from './minute.entity';
import { MinutePerson } from './minute-person';

/** Compromiso de un acta (espejo de `commitments`). El responsable es el usuario de MinutePerson. */
@Entity('minute_commitments')
export class MinuteCommitment extends MinutePerson {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Index({ unique: true })
    @Column({ type: 'int' })
    recapId: number;

    @Index()
    @Column({ type: 'char', length: 36 })
    minuteId: string;

    @ManyToOne(() => Minute, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'minute_id' })
    minute: Minute;

    @Column({ type: 'longtext', nullable: true })
    description: string | null;

    @Column({ type: 'varchar', length: 10, nullable: true })
    deliveryDate: string | null;

    @Column({ type: 'varchar', length: 10, nullable: true })
    finishedDate: string | null;

    /** Taskee: 1 pendiente, 2 terminado. */
    @Column({ type: 'int', default: 0 })
    state: number;

    @Column({ type: 'int', nullable: true })
    priority: number | null;

    @Column({ type: 'int', nullable: true })
    typeCategorie: number | null;

    @Column({ type: 'varchar', length: 19, nullable: true })
    recapCreatedAt: string | null;

    @Column({ type: 'varchar', length: 19, nullable: true })
    recapModifiedAt: string | null;
}
