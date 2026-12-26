import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { HttpService } from '@nestjs/axios';
import { Repository } from 'typeorm';
import { firstValueFrom } from 'rxjs';
import { SmarterConfig } from './entities/smarter-config.entity';
import { NotificationWhatsappTemplate } from './entities/notification-whatsapp-template.entity';
import { UpdateSmarterConfigDto, UpsertNotificationTemplateDto } from './dto/smarter.dto';

export interface SendTemplateParams {
    phone: string;
    name?: string;
    templateName: string;
    languageCode?: string;
    variables?: string[];
    buttons?: string[];
}

@Injectable()
export class SmarterService {
    private readonly logger = new Logger(SmarterService.name);

    constructor(
        @InjectRepository(SmarterConfig)
        private readonly configRepository: Repository<SmarterConfig>,
        @InjectRepository(NotificationWhatsappTemplate)
        private readonly templateRepository: Repository<NotificationWhatsappTemplate>,
        private readonly httpService: HttpService,
    ) {}

    // ===================== CONFIG =====================

    getConfig(): Promise<SmarterConfig | null> {
        return this.configRepository.findOne({ where: {}, order: { createdAt: 'ASC' } });
    }

    /** Configuración para el panel: nunca incluye el token. */
    async getPublicConfig() {
        const config = await this.getConfig();
        if (!config) return null;
        const { apiToken, ...rest } = config;
        return { ...rest, hasToken: !!apiToken };
    }

    async updateConfig(dto: UpdateSmarterConfigDto) {
        let config = await this.getConfig();
        const { apiToken, ...rest } = dto;
        if (!config) {
            if (!dto.apiUrl || !dto.slug || !apiToken) {
                throw new BadRequestException('URL, slug y token son obligatorios la primera vez.');
            }
            config = this.configRepository.create({ ...rest, apiToken } as Partial<SmarterConfig>);
        } else {
            Object.assign(config, rest);
            if (apiToken?.trim()) config.apiToken = apiToken.trim();
        }
        await this.configRepository.save(config);
        return this.getPublicConfig();
    }

    // ===================== PLANTILLAS POR NOTIFICACIÓN =====================

    findAllTemplateMappings(): Promise<NotificationWhatsappTemplate[]> {
        return this.templateRepository.find({ order: { notificationType: 'ASC' } });
    }

    findTemplateMapping(notificationType: string): Promise<NotificationWhatsappTemplate | null> {
        return this.templateRepository.findOne({ where: { notificationType } });
    }

    async upsertTemplateMapping(notificationType: string, dto: UpsertNotificationTemplateDto) {
        let mapping = await this.findTemplateMapping(notificationType);
        if (!mapping) {
            mapping = this.templateRepository.create({ notificationType });
        }
        mapping.templateName = dto.templateName;
        mapping.languageCode = dto.languageCode ?? mapping.languageCode ?? 'es';
        mapping.variables = dto.variables;
        mapping.buttons = dto.buttons ?? [];
        if (dto.enabled !== undefined) mapping.enabled = dto.enabled;
        return this.templateRepository.save(mapping);
    }

    async removeTemplateMapping(notificationType: string): Promise<void> {
        await this.templateRepository.delete({ notificationType });
    }

    // ===================== API DE SMARTER =====================

    private async requireConfig(requireEnabled = false): Promise<SmarterConfig> {
        const config = await this.getConfig();
        if (!config) throw new BadRequestException('La integración con Smarter no está configurada.');
        if (requireEnabled && !config.enabled) {
            throw new BadRequestException('La integración con Smarter está desactivada.');
        }
        return config;
    }

    private request<T>(config: SmarterConfig, method: 'get' | 'post', path: string, body?: unknown): Promise<T> {
        const url = `${config.apiUrl.replace(/\/+$/, '')}/v1/${encodeURIComponent(config.slug)}${path}`;
        return firstValueFrom(
            this.httpService.request<T>({
                method,
                url,
                data: body,
                timeout: 15000,
                headers: { 'x-api-token': config.apiToken },
            }),
        ).then(res => res.data);
    }

    private errorMessage(error: any): string {
        const message = error?.response?.data?.message || error?.message || 'Error desconocido';
        return Array.isArray(message) ? message.join(', ') : String(message);
    }

    async listInboxes(): Promise<Array<{ id: string; name: string; channel: string; status: string }>> {
        const config = await this.requireConfig();
        try {
            const res = await this.request<{ data: any[] }>(config, 'get', '/inboxes');
            return (res.data ?? [])
                .filter(i => i.channel === 'whatsapp')
                .map(i => ({ id: i.id, name: i.name, channel: i.channel, status: i.status }));
        } catch (error) {
            throw new BadRequestException(`No se pudieron leer las bandejas de Smarter: ${this.errorMessage(error)}`);
        }
    }

    async listTemplates(inboxId?: string) {
        const config = await this.requireConfig();
        const inbox = inboxId || config.inboxId;
        if (!inbox) throw new BadRequestException('Selecciona una bandeja de WhatsApp.');
        try {
            return await this.request<any[]>(config, 'get', `/mirror/inboxes/${encodeURIComponent(inbox)}/templates`);
        } catch (error) {
            throw new BadRequestException(`No se pudieron leer las plantillas: ${this.errorMessage(error)}`);
        }
    }

    /**
     * Deja el teléfono solo con dígitos y con indicativo de país. Smarter crea el contacto
     * si el teléfono no existe, así que no hace falta crearlo antes.
     */
    normalizePhone(raw: string | null | undefined, defaultCountryCode: string): string | null {
        let digits = (raw ?? '').replace(/\D/g, '');
        if (digits.startsWith('00')) digits = digits.slice(2);
        if (digits.length === 10) digits = `${defaultCountryCode}${digits}`;
        return digits.length >= 8 && digits.length <= 15 ? digits : null;
    }

    async sendTemplate(params: SendTemplateParams): Promise<void> {
        const config = await this.requireConfig(true);
        if (!config.inboxId) throw new BadRequestException('No hay bandeja de WhatsApp configurada en Smarter.');
        const to = this.normalizePhone(params.phone, config.defaultCountryCode);
        if (!to) throw new BadRequestException('Teléfono inválido para WhatsApp.');
        try {
            await this.request(config, 'post', '/whatsapp/send-template', {
                inboxId: config.inboxId,
                to,
                name: params.name,
                templateName: params.templateName,
                languageCode: params.languageCode,
                variables: params.variables ?? [],
                buttons: params.buttons,
            });
        } catch (error) {
            this.logger.error(`Fallo envío de plantilla "${params.templateName}" a ${to}: ${this.errorMessage(error)}`);
            throw new BadRequestException(`No se pudo enviar el WhatsApp: ${this.errorMessage(error)}`);
        }
    }
}
