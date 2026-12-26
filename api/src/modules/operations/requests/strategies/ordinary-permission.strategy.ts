import { Injectable, BadRequestException } from '@nestjs/common';
import { IRequestStrategy } from './request-strategy.interface';
import { Request } from '@modules/operations/requests/entities/request.entity';
import { RequestType } from '@modules/operations/requests/enums/request-type.enum';
import { OrdinaryPermissionDetailsDto } from '@modules/operations/requests/dto/details/ordinary-permission-details.dto';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { assertWithinWorkHours } from '../work-hours';

@Injectable()
export class OrdinaryPermissionStrategy implements IRequestStrategy {

    async validate(details: any, employeeId: string): Promise<void> {
        // 1. Validación de estructura
        const dto = plainToInstance(OrdinaryPermissionDetailsDto, details);
        const errors = await validate(dto);

        if (errors.length > 0) {
            throw new BadRequestException('Datos inválidos en el permiso ordinario');
        }

        // 2. Validación de Fechas (Coherencia temporal)
        const exitDate = new Date(dto.exitDateTime);
        const returnDate = new Date(dto.returnDateTime);

        if (exitDate >= returnDate) {
            throw new BadRequestException('La fecha/hora de salida debe ser anterior a la de regreso.');
        }

        if (dto.startDate && dto.endDate && new Date(dto.startDate) > new Date(dto.endDate)) {
            throw new BadRequestException('La fecha de inicio debe ser anterior o igual a la fecha de fin.');
        }

        assertWithinWorkHours(dto.exitTime, dto.returnTime);
        // Nota: Ya NO lanzamos error si isUpToDate es false. 
        // Se permite pasar, pero el dato queda guardado para que el aprobador lo vea.
    }

    /**
     * Aquí calculamos las horas automáticamente.
     * Esto hace que el reporte sea mucho más rápido y legible.
     */
    async processBeforeSave(details: any): Promise<any> {
        const start = new Date(details.exitDateTime);
        const end = new Date(details.returnDateTime);

        // Diferencia en milisegundos
        const diffMs = end.getTime() - start.getTime();

        // Convertir a horas (con decimales para mayor precisión, ej: 1.5 horas)
        const hoursPerDay = diffMs / (1000 * 60 * 60);

        // Días del rango (inclusive). Sin rango, es un solo día.
        let days = 1;
        if (details.startDate && details.endDate) {
            const s = new Date(details.startDate + 'T00:00:00Z');
            const e = new Date(details.endDate + 'T00:00:00Z');
            days = Math.round((e.getTime() - s.getTime()) / 86400000) + 1;
        }
        const durationHours = hoursPerDay * days;

        return {
            ...details,
            days,
            hoursPerDay: parseFloat(hoursPerDay.toFixed(2)),
            // Guardamos el cálculo con 2 decimales para limpieza visual
            durationHours: parseFloat(durationHours.toFixed(2))
        };
    }

    async onApprove(request: Request): Promise<void> {
        // Log informativo
        const hours = request.details['durationHours'];
        console.log(`Permiso ordinario de ${hours} horas aprobado.`);
    }

    async onReject(request: Request): Promise<void> {
        // Sin acciones extra
    }

    getRequestType(): string {
        return RequestType.ORDINARY_PERMISSION;
    }
}