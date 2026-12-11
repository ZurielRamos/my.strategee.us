import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

/**
 * Acta. Espejo de `contacs` de recapmeeting (mismo equipo), con su autor tal como está allá.
 * Las fechas se guardan como texto 'Y-m-d H:i:s', igual que las entrega recapmeeting, para no
 * introducir conversiones de zona horaria. El cliente y el proyecto se enlazan por su id de recapmeeting.
 */
@Entity('minutes')
@Index(['state', 'recapCreatedAt'])
export class Minute {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Index({ unique: true })
    @Column({ type: 'int' })
    recapId: number;

    /** Consecutivo dentro del proyecto (0 en borradores). */
    @Column({ type: 'int', default: 0 })
    number: number;

    /** HTML del acta. */
    @Column({ type: 'longtext' })
    description: string;

    @Column({ type: 'varchar', length: 19, nullable: true })
    startDate: string | null;

    @Column({ type: 'varchar', length: 19, nullable: true })
    endDate: string | null;

    @Column({ type: 'varchar', length: 255, nullable: true })
    duration: string | null;

    /** 0 finalizada, 1 borrador, 3 por calificar, 4 borrador en edición. */
    @Column({ type: 'int' })
    state: number;

    /** Cliente y proyecto en recapmeeting; null si el borrador no los tiene (recapmeeting guarda 0). */
    @Index()
    @Column({ type: 'int', nullable: true })
    recapClientId: number | null;

    @Index()
    @Column({ type: 'int', nullable: true })
    recapProjectId: number | null;

    @Column({ type: 'int' })
    authorRecapUserId: number;

    @Index()
    @Column({ type: 'varchar', length: 100, default: '' })
    authorEmail: string;

    @Column({ type: 'varchar', length: 255, default: '' })
    authorFirstName: string;

    @Column({ type: 'varchar', length: 255, default: '' })
    authorLastName: string;

    @Column({ type: 'varchar', length: 255, nullable: true })
    authorImg: string | null;

    @Column({ type: 'longtext', nullable: true })
    copies: string | null;

    /** Protegida con contraseña: solo su autor la ve (no se guarda la contraseña). */
    @Column({ default: false })
    hasPassword: boolean;

    @Column({ type: 'int', nullable: true })
    approval: number | null;

    @Column({ type: 'int', nullable: true })
    inApproval: number | null;

    @Column({ default: false })
    wasSent: boolean;

    @Column({ type: 'varchar', length: 19 })
    recapCreatedAt: string;

    @Column({ type: 'varchar', length: 19 })
    recapModifiedAt: string;

    /** Huella del contenido recibido (acta e hijos): si no cambia, la sincronización no reescribe nada. */
    @Column({ type: 'char', length: 40 })
    syncHash: string;

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
