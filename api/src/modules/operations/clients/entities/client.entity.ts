import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

/**
 * Cliente de la empresa. Es un espejo de la tabla `clients` de recapmeeting (mismo equipo):
 * los datos se escriben en recapmeeting y se copian aquí, así ambos sistemas muestran lo mismo.
 */
@Entity('clients')
export class Client {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    /** Id del cliente en recapmeeting. */
    @Index({ unique: true })
    @Column({ type: 'int' })
    recapId: number;

    @Index()
    @Column({ type: 'varchar', length: 100 })
    name: string;

    /** Máximo 300 caracteres, igual que en recapmeeting. */
    @Column({ type: 'text' })
    description: string;

    /** Nombre del archivo del logo en recapmeeting (webroot/files/Client). */
    @Column({ type: 'varchar', length: 100, nullable: true })
    logoFile: string | null;

    @Column({ type: 'varchar', length: 500, nullable: true })
    logoUrl: string | null;

    /** `state` de recapmeeting: 1 habilitado, 0 deshabilitado. */
    @Column({ default: true })
    isActive: boolean;

    @Column({ type: 'text', nullable: true })
    emailCopies: string | null;

    /** Usuario de recapmeeting que lo creó. */
    @Column({ type: 'int', nullable: true })
    recapUserId: number | null;

    @Column({ type: 'varchar', length: 19, nullable: true })
    recapCreatedAt: string | null;

    /** "modified" del cliente en recapmeeting la última vez que se sincronizó. */
    @Column({ type: 'varchar', length: 19 })
    recapModifiedAt: string;

    /** El cliente ya no existe en recapmeeting. No se muestra, pero se conserva por si reaparece. */
    @Column({ default: false })
    removedFromRecap: boolean;

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
