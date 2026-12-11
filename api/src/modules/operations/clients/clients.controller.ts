import {
    BadRequestException, Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Query,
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
import { ClientsService } from './clients.service';
import { ClientsSyncService } from './clients-sync.service';
import { CreateClientDto, ListClientsDto, UpdateClientDto } from './dto/client.dto';

/** Mismas restricciones que recapmeeting: jpg, png o gif de hasta 10 MB. */
const LOGO_MIME_TYPES = ['image/jpeg', 'image/png', 'image/gif'];
const uploadOptions = { storage: memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } };

function checkLogo(file?: Express.Multer.File) {
    if (file && !LOGO_MIME_TYPES.includes(file.mimetype)) {
        throw new BadRequestException('La imagen no es jpg, gif ni png.');
    }
}

/**
 * Clientes (mismos de recapmeeting). Los cambios se hacen en nombre del usuario autenticado,
 * que debe existir como colaborador en recapmeeting.
 */
@ApiTags('Clients')
@ApiBearerAuth()
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('clients')
export class ClientsController {
    constructor(
        private readonly clientsService: ClientsService,
        private readonly syncService: ClientsSyncService,
    ) { }

    @Get()
    @ApiOperation({ summary: 'Lista paginada de clientes, con búsqueda y filtro de estado' })
    list(@Query() query: ListClientsDto) {
        return this.clientsService.list(query);
    }

    @Post('sync')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Reimporta todos los clientes desde recapmeeting' })
    async sync() {
        const result = await this.syncService.sync(true);
        return result ?? { running: true };
    }

    @Get('sync/status')
    @ApiOperation({ summary: 'Si la importación inicial desde recapmeeting terminó y si hay una sincronización en curso' })
    async syncStatus() {
        return { initialized: await this.syncService.isInitialized(), running: this.syncService.isRunning };
    }

    @Get(':id')
    @ApiOperation({ summary: 'Detalle de un cliente' })
    findOne(@Param('id') id: string) {
        return this.clientsService.findOne(id);
    }

    @Post()
    @ApiConsumes('multipart/form-data')
    @UseInterceptors(FileInterceptor('logo', uploadOptions))
    @ApiOperation({ summary: 'Crea un cliente en recapmeeting (el logo es obligatorio)' })
    create(@ActiveUser('email') email: string, @Body() dto: CreateClientDto, @UploadedFile() logo?: Express.Multer.File) {
        if (!logo) throw new BadRequestException('La imagen del cliente es requerida.');
        checkLogo(logo);
        return this.clientsService.create(email, dto, logo);
    }

    @Patch(':id')
    @ApiConsumes('multipart/form-data')
    @UseInterceptors(FileInterceptor('logo', uploadOptions))
    @ApiOperation({ summary: 'Edita un cliente; sin logo nuevo conserva el actual' })
    update(
        @ActiveUser('email') email: string,
        @Param('id') id: string,
        @Body() dto: UpdateClientDto,
        @UploadedFile() logo?: Express.Multer.File,
    ) {
        checkLogo(logo);
        return this.clientsService.update(email, id, dto, logo);
    }
}
