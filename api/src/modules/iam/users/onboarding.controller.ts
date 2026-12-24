import { Body, Controller, Delete, Get, Param, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AccessTokenGuard } from '../authentication/guards/access-token.guard';
import { ActiveUser } from '../authorization/decorators/active-user.decorator';
import { UsersService } from './users.service';
import { UpdateOnboardingProgressDto } from './dto/update-onboarding-progress.dto';

@ApiTags('Onboarding')
@ApiBearerAuth()
@Controller('onboarding')
@UseGuards(AccessTokenGuard)
export class OnboardingController {
    constructor(private readonly usersService: UsersService) { }

    @Get('progress')
    @ApiOperation({ summary: 'Progreso de tutoriales del usuario autenticado' })
    getProgress(@ActiveUser('sub') userId: string) {
        return this.usersService.getOnboardingProgress(userId);
    }

    @Put('progress')
    @ApiOperation({ summary: 'Marcar un tutorial como completado u omitido' })
    updateProgress(@ActiveUser('sub') userId: string, @Body() dto: UpdateOnboardingProgressDto) {
        return this.usersService.setOnboardingProgress(userId, dto.tutorialId, dto.status);
    }

    @Delete('progress/:tutorialId')
    @ApiOperation({ summary: 'Reiniciar un tutorial (volver a mostrarlo como pendiente)' })
    resetProgress(@ActiveUser('sub') userId: string, @Param('tutorialId') tutorialId: string) {
        return this.usersService.resetOnboardingProgress(userId, tutorialId);
    }
}
