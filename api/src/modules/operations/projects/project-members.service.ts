import { randomUUID } from 'crypto';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RecapApiService } from '../recap/recap-api.service';
import { ProjectMember } from './entities/project-member.entity';
import { Change, ProjectsService } from './projects.service';
import { RecapProjectMemberRow, toProjectMemberFields } from './project-member.mapper';

export type { RecapProjectMemberRow } from './project-member.mapper';
import { AddProjectMembersDto } from './dto/project.dto';

/** Usuario que se puede agregar (ms_project_member_candidates). */
export interface RecapCandidateRow {
    user_id: string;
    email: string;
    firstname: string | null;
    lastname: string | null;
    account_state: string;
    type: 'collaborator' | 'external';
}

export type ProjectMemberView = ProjectMember & { name: string; isCreator: boolean };

const COMPARED = ['projectId', 'recapUserId', 'email', 'firstName', 'lastName', 'photoUrl', 'isAccountActive', 'type', 'isActive'] as const;

/**
 * Usuarios con acceso a las actas de un proyecto: colaboradores de la empresa o asistentes externos
 * del cliente. El creador del proyecto siempre tiene acceso.
 */
@Injectable()
export class ProjectMembersService {
    constructor(
        @InjectRepository(ProjectMember)
        private readonly memberRepository: Repository<ProjectMember>,
        private readonly projectsService: ProjectsService,
        private readonly recap: RecapApiService,
    ) { }

    async list(projectId: string): Promise<ProjectMemberView[]> {
        const project = await this.projectsService.findOne(projectId);
        const members = await this.memberRepository.find({ where: { projectId } });
        return members
            .map((member) => this.toView(member, project.recapUserId))
            .sort((a, b) => Number(b.isCreator) - Number(a.isCreator) || (a.name || a.email).localeCompare(b.name || b.email, 'es'));
    }

    async candidates(email: string, projectId: string) {
        const project = await this.projectsService.findOne(projectId);
        const rows = await this.recap.call<RecapCandidateRow[]>('ms_project_member_candidates', email, { project_id: project.recapId });
        return rows.map((row) => ({
            recapUserId: Number(row.user_id),
            email: row.email,
            name: `${row.firstname ?? ''} ${row.lastname ?? ''}`.trim(),
            type: row.type,
            isAccountActive: row.account_state === '1',
        }));
    }

    /** Todo o nada: si algún usuario no se puede agregar, recapmeeting no agrega ninguno. */
    async add(email: string, projectId: string, dto: AddProjectMembersDto): Promise<ProjectMemberView[]> {
        const project = await this.projectsService.findOne(projectId);
        const rows = await this.recap.call<RecapProjectMemberRow[]>('ms_add_project_members', email, {
            project_id: project.recapId,
            user_ids: dto.userIds,
        });
        const saved: ProjectMember[] = [];
        for (const row of rows) {
            const existing = await this.memberRepository.findOne({ where: { projectId, recapUserId: Number(row.user_id) } });
            const change = this.diff(row, projectId, existing);
            saved.push(change.outcome === 'unchanged' ? change.entity : await this.memberRepository.save(change.entity));
        }
        return saved.map((member) => this.toView(member, project.recapUserId));
    }

    async remove(email: string, projectId: string, memberId: string): Promise<void> {
        const project = await this.projectsService.findOne(projectId);
        const member = await this.memberRepository.findOne({ where: { id: memberId, projectId } });
        if (!member) {
            throw new NotFoundException(`Miembro con ID ${memberId} no encontrado`);
        }
        if (member.recapUserId === project.recapUserId) {
            throw new ConflictException('El creador del proyecto siempre tiene acceso a sus actas.');
        }
        await this.recap.call('ms_remove_project_member', email, { project_id: project.recapId, user_id: member.recapUserId });
        await this.memberRepository.delete({ projectId, recapUserId: member.recapUserId });
    }

    diff(row: RecapProjectMemberRow, projectId: string, existing: ProjectMember | null): Change<ProjectMember> {
        const fields = toProjectMemberFields(row, projectId);
        if (!existing) {
            return { entity: this.memberRepository.create({ id: randomUUID(), ...fields }), outcome: 'created' };
        }
        if (existing.recapId === fields.recapId && COMPARED.every((key) => (existing[key] ?? null) === (fields[key] ?? null))) {
            return { entity: existing, outcome: 'unchanged' };
        }
        return { entity: Object.assign(existing, fields), outcome: 'updated' };
    }

    toView(member: ProjectMember, creatorRecapId: number | null): ProjectMemberView {
        return Object.assign(member, {
            name: `${member.firstName} ${member.lastName}`.trim(),
            isCreator: creatorRecapId !== null && member.recapUserId === creatorRecapId,
        });
    }
}
