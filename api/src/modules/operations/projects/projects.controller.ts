import {
    BadRequestException, Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query,
    UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AccessTokenGuard } from '@modules/iam/authentication/guards/access-token.guard';
import { RolesGuard } from '@modules/iam/authorization/guards/roles.guard';
import { Roles } from '@modules/iam/authorization/decorators/roles.decorator';
import { ActiveUser } from '@modules/iam/authorization/decorators/active-user.decorator';
import { Role } from '@modules/iam/authorization/enums/role.enum';
import { ProjectsService } from './projects.service';
import { ProjectsSyncService } from './projects-sync.service';
import { ProjectMembersService } from './project-members.service';
import { AddProjectMembersDto, CreateProjectDto, ListProjectsDto, UpdateProjectDto } from './dto/project.dto';

/** Mismas restricciones que recapmeeting: jpg, png o gif de hasta 10 MB. */
const LOGO_MIME_TYPES = ['image/jpeg', 'image/png', 'image/gif'];
const uploadOptions = { storage: memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } };

function checkLogo(file?: Express.Multer.File) {
    if (file && !LOGO_MIME_TYPES.includes(file.mimetype)) {
        throw new BadRequestException('La imagen no es jpg, gif ni png.');
    }
}

/** Proyectos (mismos de recapmeeting). Los cambios se hacen en nombre del usuario autenticado. */
@ApiTags('Projects')
@ApiBearerAuth()
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('projects')
export class ProjectsController {
    constructor(
        private readonly projectsService: ProjectsService,
        private readonly syncService: ProjectsSyncService,
    ) { }

    @Get()
    @ApiOperation({ summary: 'Lista paginada de proyectos, con búsqueda y filtros de cliente y estado' })
    list(@Query() query: ListProjectsDto) {
        return this.projectsService.list(query);
    }

    @Get('sync/status')
    @ApiOperation({ summary: 'Si la importación inicial de proyectos terminó y si hay una sincronización en curso' })
    async syncStatus() {
        return { initialized: await this.syncService.isInitialized(), running: this.syncService.isRunning };
    }

    @Post('sync')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Reimporta proyectos y miembros desde recapmeeting' })
    async sync() {
        return (await this.syncService.sync()) ?? { running: true };
    }

    @Get(':id')
    @ApiOperation({ summary: 'Detalle de un proyecto' })
    findOne(@Param('id') id: string) {
        return this.projectsService.findOne(id);
    }

    @Post()
    @ApiConsumes('multipart/form-data')
    @UseInterceptors(FileInterceptor('logo', uploadOptions))
    @ApiOperation({ summary: 'Crea un proyecto en recapmeeting (el logo es obligatorio)' })
    create(@ActiveUser('email') email: string, @Body() dto: CreateProjectDto, @UploadedFile() logo?: Express.Multer.File) {
        if (!logo) throw new BadRequestException('La imagen del proyecto es requerida.');
        checkLogo(logo);
        return this.projectsService.create(email, dto, logo);
    }

    @Patch(':id')
    @ApiConsumes('multipart/form-data')
    @UseInterceptors(FileInterceptor('logo', uploadOptions))
    @ApiOperation({ summary: 'Edita un proyecto; sin logo nuevo conserva el actual' })
    update(
        @ActiveUser('email') email: string,
        @Param('id') id: string,
        @Body() dto: UpdateProjectDto,
        @UploadedFile() logo?: Express.Multer.File,
    ) {
        checkLogo(logo);
        return this.projectsService.update(email, id, dto, logo);
    }
}

/** Usuarios con acceso a las actas del proyecto. */
@ApiTags('Projects')
@ApiBearerAuth()
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('projects/:projectId/members')
export class ProjectMembersController {
    constructor(private readonly membersService: ProjectMembersService) { }

    @Get()
    @ApiOperation({ summary: 'Miembros del proyecto' })
    list(@Param('projectId') projectId: string) {
        return this.membersService.list(projectId);
    }

    @Get('candidates')
    @ApiOperation({ summary: 'Colaboradores y externos del cliente que aún no son miembros' })
    candidates(@ActiveUser('email') email: string, @Param('projectId') projectId: string) {
        return this.membersService.candidates(email, projectId);
    }

    @Post()
    @ApiOperation({ summary: 'Da acceso a las actas del proyecto (todo o nada)' })
    add(@ActiveUser('email') email: string, @Param('projectId') projectId: string, @Body() dto: AddProjectMembersDto) {
        return this.membersService.add(email, projectId, dto);
    }

    @Delete(':memberId')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Quita el acceso de un miembro (no aplica al creador)' })
    remove(@ActiveUser('email') email: string, @Param('projectId') projectId: string, @Param('memberId') memberId: string) {
        return this.membersService.remove(email, projectId, memberId);
    }
}
