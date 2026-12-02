import { BadRequestException, Controller, Get, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AccessTokenGuard } from '@modules/iam/authentication/guards/access-token.guard';
import { RolesGuard } from '@modules/iam/authorization/guards/roles.guard';
import { Roles } from '@modules/iam/authorization/decorators/roles.decorator';
import { Role } from '@modules/iam/authorization/enums/role.enum';
import { ActiveUser } from '@modules/iam/authorization/decorators/active-user.decorator';
import { JwtPayload } from '@modules/iam/authentication/interfaces/jwt-payload.interface';
import { HealthService } from './health.service';

/** Datos sensibles: el empleado solo ve los suyos; RR. HH. y admin ven los de cualquier empleado. */
@ApiTags('Employee Health')
@ApiBearerAuth()
@UseGuards(AccessTokenGuard, RolesGuard)
@Controller('employee-health')
export class HealthController {
    constructor(private readonly service: HealthService) { }

    @Get('my')
    @Roles(Role.EMPLOYEE)
    @ApiOperation({ summary: 'Obtener mi información de salud' })
    getMine(@ActiveUser() user: JwtPayload) {
        if (!user.employeeId) throw new BadRequestException('El usuario no tiene un empleado asociado');
        return this.service.findByEmployee(user.employeeId);
    }

    @Get('employee/:employeeId')
    @Roles(Role.ADMIN, Role.HR_MANAGER)
    @ApiOperation({ summary: 'Obtener la información de salud de un empleado (admin)' })
    getByEmployee(@Param('employeeId', ParseUUIDPipe) employeeId: string) {
        return this.service.findByEmployee(employeeId);
    }
}
