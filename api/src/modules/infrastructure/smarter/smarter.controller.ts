import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SmarterService } from './smarter.service';
import { UpdateSmarterConfigDto, UpsertNotificationTemplateDto, TEMPLATE_VARIABLE_SOURCES, TEMPLATE_BUTTON_SOURCES } from './dto/smarter.dto';
import { NOTIFICATION_TEMPLATE_KEYS } from '../../notifications/notification-template-keys';
import { AccessTokenGuard } from '../../iam/authentication/guards/access-token.guard';
import { RolesGuard } from '../../iam/authorization/guards/roles.guard';
import { Roles } from '../../iam/authorization/decorators/roles.decorator';
import { Role } from '../../iam/authorization/enums/role.enum';

@ApiTags('Smarter')
@Controller('smarter')
@ApiBearerAuth()
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(Role.ADMIN)
export class SmarterController {
    constructor(private readonly smarterService: SmarterService) {}

    @Get('config')
    @ApiOperation({ summary: 'Configuración de la integración con Smarter (sin token)' })
    getConfig() {
        return this.smarterService.getPublicConfig();
    }

    @Patch('config')
    @ApiOperation({ summary: 'Actualizar la configuración de Smarter' })
    updateConfig(@Body() dto: UpdateSmarterConfigDto) {
        return this.smarterService.updateConfig(dto);
    }

    @Get('inboxes')
    @ApiOperation({ summary: 'Bandejas de WhatsApp disponibles en Smarter' })
    listInboxes() {
        return this.smarterService.listInboxes();
    }

    @Get('templates')
    @ApiOperation({ summary: 'Plantillas aprobadas de la bandeja' })
    listTemplates(@Query('inboxId') inboxId?: string) {
        return this.smarterService.listTemplates(inboxId);
    }

    @Get('notification-templates')
    @ApiOperation({ summary: 'Plantilla asignada a cada tipo de notificación' })
    async listMappings() {
        return {
            notificationKeys: NOTIFICATION_TEMPLATE_KEYS,
            variableSources: TEMPLATE_VARIABLE_SOURCES,
            buttonSources: TEMPLATE_BUTTON_SOURCES,
            mappings: await this.smarterService.findAllTemplateMappings(),
        };
    }

    @Put('notification-templates/:type')
    @ApiOperation({ summary: 'Asignar plantilla a un tipo de notificación' })
    upsertMapping(@Param('type') type: string, @Body() dto: UpsertNotificationTemplateDto) {
        return this.smarterService.upsertTemplateMapping(this.validType(type), dto);
    }

    @Delete('notification-templates/:type')
    @ApiOperation({ summary: 'Quitar la plantilla de un tipo de notificación' })
    removeMapping(@Param('type') type: string) {
        return this.smarterService.removeTemplateMapping(this.validType(type));
    }

    private validType(type: string): string {
        if (!NOTIFICATION_TEMPLATE_KEYS.some(k => k.key === type)) {
            throw new BadRequestException('Tipo de notificación no válido');
        }
        return type;
    }
}
