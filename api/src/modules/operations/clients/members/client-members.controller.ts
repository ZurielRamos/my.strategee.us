import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AccessTokenGuard } from '@modules/iam/authentication/guards/access-token.guard';
import { RolesGuard } from '@modules/iam/authorization/guards/roles.guard';
import { Roles } from '@modules/iam/authorization/decorators/roles.decorator';
import { ActiveUser } from '@modules/iam/authorization/decorators/active-user.decorator';
import { Role } from '@modules/iam/authorization/enums/role.enum';
import { ClientMembersService } from './client-members.service';
import { AddClientMembersDto } from './dto/client-member.dto';

/**
 * Miembros de un cliente (asistentes externos de recapmeeting). Los cambios se hacen en nombre
 * del usuario autenticado, que debe existir como colaborador en recapmeeting.
 */
@ApiTags('Clients')
@ApiBearerAuth()
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('clients/:clientId/members')
export class ClientMembersController {
    constructor(private readonly membersService: ClientMembersService) { }

    @Get()
    @ApiOperation({ summary: 'Miembros del cliente' })
    list(@Param('clientId') clientId: string) {
        return this.membersService.list(clientId);
    }

    @Post()
    @ApiOperation({ summary: 'Invita por correo a nuevos miembros del cliente (todo o nada)' })
    add(@ActiveUser('email') email: string, @Param('clientId') clientId: string, @Body() dto: AddClientMembersDto) {
        return this.membersService.add(email, clientId, dto);
    }

    @Delete(':memberId')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Quita a un miembro del cliente' })
    remove(@ActiveUser('email') email: string, @Param('clientId') clientId: string, @Param('memberId') memberId: string) {
        return this.membersService.remove(email, clientId, memberId);
    }
}
