import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { Client } from '../../entities/client.entity';

/**
 * Miembro de un cliente: asistente externo que puede ser invitado a las actas de ese cliente.
 * Es un espejo de `user_teams` (type_user = 2) de recapmeeting, junto con los datos de su usuario.
 */
@Entity('client_members')
export class ClientMember {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    /** Id de la asignación en recapmeeting (user_teams.id). */
    @Index({ unique: true })
    @Column({ type: 'int' })
    recapId: number;

    @Index()
    @Column({ type: 'char', length: 36 })
    clientId: string;

    @ManyToOne(() => Client, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'client_id' })
    client: Client;

    /** Id del usuario en recapmeeting. */
    @Column({ type: 'int' })
    recapUserId: number;

    /** Usuario de recapmeeting que lo agregó. */
    @Column({ type: 'int', nullable: true })
    recapOwnerId: number | null;

    @Index()
    @Column({ type: 'varchar', length: 100 })
    email: string;

    /** Vacío hasta que la persona activa su cuenta. */
    @Column({ type: 'varchar', length: 255, default: '' })
    firstName: string;

    @Column({ type: 'varchar', length: 255, default: '' })
    lastName: string;

    @Column({ type: 'varchar', length: 20, nullable: true })
    phone: string | null;

    @Column({ type: 'varchar', length: 500, nullable: true })
    photoUrl: string | null;

    /** La persona ya activó su cuenta. Si es false, la invitación sigue pendiente. */
    @Column({ default: false })
    isAccountActive: boolean;

    /** Deshabilitado en la empresa (user_teams.user_state = 1). */
    @Column({ default: false })
    isDisabled: boolean;

    /** Licencia vencida en recapmeeting (user_teams.state = 0): no se puede remover. */
    @Column({ default: false })
    isLicenseExpired: boolean;

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
