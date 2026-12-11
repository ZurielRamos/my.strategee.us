import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { Project } from './project.entity';

export enum ProjectMemberType {
    COLLABORATOR = 'collaborator',
    EXTERNAL = 'external',
    /** Ya no pertenece a la empresa ni al cliente, pero conserva el acceso en recapmeeting. */
    OTHER = 'other',
}

/**
 * Usuario con acceso a las actas de un proyecto. Espejo de `projects_privacity` de recapmeeting,
 * junto con los datos del usuario.
 */
@Entity('project_members')
@Index(['projectId', 'recapUserId'], { unique: true })
export class ProjectMember {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    /** Id de la fila en recapmeeting (projects_privacity.id). */
    @Index({ unique: true })
    @Column({ type: 'int' })
    recapId: number;

    @Column({ type: 'char', length: 36 })
    projectId: string;

    @ManyToOne(() => Project, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'project_id' })
    project: Project;

    @Column({ type: 'int' })
    recapUserId: number;

    @Column({ type: 'varchar', length: 100 })
    email: string;

    @Column({ type: 'varchar', length: 255, default: '' })
    firstName: string;

    @Column({ type: 'varchar', length: 255, default: '' })
    lastName: string;

    @Column({ type: 'varchar', length: 500, nullable: true })
    photoUrl: string | null;

    @Column({ default: false })
    isAccountActive: boolean;

    @Column({ type: 'varchar', length: 20, default: ProjectMemberType.COLLABORATOR })
    type: ProjectMemberType;

    /** false si está deshabilitado o con licencia vencida en la empresa. */
    @Column({ default: true })
    isActive: boolean;

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
