import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Minute } from './minute.entity';
import { MinutePerson } from './minute-person';

/** Asistente de un acta (espejo de `assistants`). */
@Entity('minute_attendees')
export class MinuteAttendee extends MinutePerson {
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

    /** 1 colaborador, 2 asistente externo. */
    @Column({ type: 'int', nullable: true })
    typeUser: number | null;

    @Column({ type: 'int', nullable: true })
    state: number | null;
}
