import { Column } from 'typeorm';

/** Datos de un usuario de recapmeeting tal como aparecen en el acta (asistente o responsable). */
export abstract class MinutePerson {
    @Column({ type: 'int', nullable: true })
    recapUserId: number | null;

    @Column({ type: 'varchar', length: 100, default: '' })
    email: string;

    @Column({ type: 'varchar', length: 255, default: '' })
    firstName: string;

    @Column({ type: 'varchar', length: 255, default: '' })
    lastName: string;

    @Column({ type: 'varchar', length: 255, nullable: true })
    img: string | null;
}
