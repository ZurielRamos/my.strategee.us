import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ClientsModule } from '../clients/clients.module';
import { Client } from '../clients/entities/client.entity';
import { Project } from './entities/project.entity';
import { ProjectMember } from './entities/project-member.entity';
import { ProjectMembersController, ProjectsController } from './projects.controller';
import { ProjectsService } from './projects.service';
import { ProjectMembersService } from './project-members.service';
import { ProjectsSyncService } from './projects-sync.service';

@Module({
    imports: [TypeOrmModule.forFeature([Project, ProjectMember, Client]), ClientsModule],
    controllers: [ProjectsController, ProjectMembersController],
    providers: [ProjectsService, ProjectMembersService, ProjectsSyncService],
    exports: [ProjectsService],
})
export class ProjectsModule { }
