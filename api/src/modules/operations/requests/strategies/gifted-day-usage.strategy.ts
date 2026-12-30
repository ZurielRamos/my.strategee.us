import { Injectable, BadRequestException, Inject, forwardRef } from '@nestjs/common';
import { IRequestStrategy } from './request-strategy.interface';
import { Request } from '@modules/operations/requests/entities/request.entity';
import { RequestType } from '@modules/operations/requests/enums/request-type.enum';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { GiftedDaysService } from '@modules/operations/gifted-days/gifted-days.service';
import { GiftedDayUsageDetailsDto } from '@modules/operations/requests/dto/details/gifted-day-usage-details.dto';

@Injectable()
export class GiftedDayUsageStrategy implements IRequestStrategy {
    constructor(
        @Inject(forwardRef(() => GiftedDaysService))
        private giftedDaysService: GiftedDaysService,
    ) { }

    async validate(details: any, employeeId: string): Promise<void> {
        // 1. Verificar elegibilidad por tipo de contrato
        await this.giftedDaysService.validateEligibility(employeeId);

        // 2. Validar estructura del DTO
        const dto = plainToInstance(GiftedDayUsageDetailsDto, details);
        const errors = await validate(dto);

        if (errors.length > 0) {
            const messages = errors.map(e => Object.values(e.constraints || {}).join(', ')).join('; ');
            throw new BadRequestException(`Validación fallida: ${messages}`);
        }

        // 3. Validar que startDate <= endDate
        const start = new Date(dto.startDate);
        const end = new Date(dto.endDate);
        if (start > end) {
            throw new BadRequestException('La fecha de inicio no puede ser posterior a la fecha de fin');
        }

        // 4. Días solicitados: hábiles del rango, o 0.5 si es medio día
        const requestedDays = this.requestedDays(dto);
        // 5. Validar que los días calculados coincidan con los declarados
        if (requestedDays !== dto.days) {
            throw new BadRequestException(
                `Los días declarados (${dto.days}) no coinciden con los días calculados (${requestedDays})`,
            );
        }
        // 6. Validar saldo disponible
        const balance = await this.giftedDaysService.getEmployeeBalance(employeeId);
        if (balance.availableDays < requestedDays) {
            throw new BadRequestException(
                `Saldo insuficiente. Tienes ${balance.availableDays} días disponibles y solicitas ${requestedDays}.`,
            );
        }
    }

    /**
     * Días a descontar: 0.5 si es medio día (solo con un único día, que no sea domingo); si no, los días
     * hábiles del rango (lunes a sábado).
     */
    private requestedDays(dto: { startDate: string; endDate: string; halfDay?: boolean }): number {
        const businessDays = this.calculateBusinessDays(dto.startDate, dto.endDate);
        if (!dto.halfDay) return businessDays;
        if (dto.startDate.substring(0, 10) !== dto.endDate.substring(0, 10) || businessDays !== 1) {
            throw new BadRequestException('El medio día solo aplica para un único día (de lunes a sábado).');
        }
        return 0.5;
    }

    async processBeforeSave(details: any, employeeId?: string): Promise<any> {
        const days = this.requestedDays(details);
        details.days = days;

        if (employeeId) {
            try {
                const balance = await this.giftedDaysService.getEmployeeBalance(employeeId);
                details.balanceAfter = balance.availableDays - days;
            } catch (error) {
                console.warn('No se pudo calcular balanceAfter:', error);
            }
        }

        return details;
    }

    async onApprove(request: Request): Promise<void> {
        const details = request.details as GiftedDayUsageDetailsDto;

        // Re-verificar elegibilidad al momento de aprobar
        await this.giftedDaysService.validateEligibility(request.employeeId);

        // Verificar saldo suficiente al momento de aprobar
        const balance = await this.giftedDaysService.getEmployeeBalance(request.employeeId);
        if (balance.availableDays < details.days) {
            throw new BadRequestException(
                `Saldo insuficiente al aprobar. Disponible: ${balance.availableDays} días, Solicitado: ${details.days} días`,
            );
        }

        // Registrar el uso en el ledger
        await this.giftedDaysService.registerUsage(request.employeeId, details.days, request.id);

        console.log(
            `[Días Obsequiados] Solicitud #${request.id} aprobada. ${details.days} días descontados para empleado ${request.employeeId}`,
        );
    }

    async onReject(request: Request): Promise<void> {
        // No se requiere acción. Al pasar a REJECTED, el saldo pendiente se libera automáticamente.
        console.log(`[Días Obsequiados] Solicitud #${request.id} rechazada. Días liberados.`);
    }

    getRequestType(): string {
        return RequestType.GIFTED_DAY_USAGE;
    }

    /**
     * Calcula días hábiles entre dos fechas (lunes a sábado, excluye domingos).
     * Las fechas son YYYY-MM-DD y se recorren en UTC, para no depender de la zona horaria del servidor.
     */
    private calculateBusinessDays(startStr: string, endStr: string): number {
        const DAY_MS = 86_400_000;
        const start = Date.parse(`${startStr.substring(0, 10)}T00:00:00Z`);
        const end = Date.parse(`${endStr.substring(0, 10)}T00:00:00Z`);
        let count = 0;
        for (let t = start; t <= end; t += DAY_MS) {
            if (new Date(t).getUTCDay() !== 0) count++; // Excluir domingos
        }
        return count;
    }
}
