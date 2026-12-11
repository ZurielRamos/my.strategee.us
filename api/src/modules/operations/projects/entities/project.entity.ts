import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { Client } from '../../clients/entities/client.entity';

/**
 * Proyecto de un cliente. Es un espejo de la tabla `projects` de recapmeeting (mismo equipo):
 * los datos se escriben en recapmeeting y se copian aquí.
 */
@Entity('projects')
export class Project {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    /** Id del proyecto en recapmeeting. */
    @Index({ unique: true })
    @Column({ type: 'int' })
    recapId: number;

    @Index()
    @Column({ type: 'char', length: 36 })
    clientId: string;

    @ManyToOne(() => Client, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'client_id' })
    client: Client;

    @Index()
    @Column({ type: 'varchar', length: 100 })
    name: string;

    /** Máximo 300 caracteres, igual que en recapmeeting. */
    @Column({ type: 'text' })
    description: string;

    /** Número con el que empieza la numeración de sus actas. No se puede cambiar si ya tiene actas. */
    @Column({ type: 'int', default: 1 })
    startNumber: number;

    /** Actas del proyecto en recapmeeting (de cualquier estado). */
    @Column({ type: 'int', default: 0 })
    minutesCount: number;

    @Column({ type: 'varchar', length: 255, nullable: true })
    logoFile: string | null;

    @Column({ type: 'varchar', length: 500, nullable: true })
    logoUrl: string | null;

    /** `state` de recapmeeting: 1 habilitado, 0 deshabilitado. */
    @Column({ default: true })
    isActive: boolean;

    /** Correos que reciben copia de cada acta del proyecto, separados por coma. */
    @Column({ type: 'text', nullable: true })
    emailCopies: string | null;

    /** Usuario de recapmeeting que lo creó: siempre tiene acceso a sus actas. */
    @Column({ type: 'int', nullable: true })
    recapUserId: number | null;

    @Column({ type: 'varchar', length: 19, nullable: true })
    recapCreatedAt: string | null;

    @Column({ type: 'varchar', length: 19 })
    recapModifiedAt: string;

    /** El proyecto ya no existe en recapmeeting. No se muestra, pero se conserva por si reaparece. */
    @Column({ default: false })
    removedFromRecap: boolean;

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
