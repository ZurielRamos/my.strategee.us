import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

export class ApproveRegistrationDto {
    @ApiPropertyOptional({ description: 'Cargo a asignar al aprobar. Si se omite se usa el cargo actual del empleado.' })
    @IsOptional()
    @IsUUID()
    positionId?: string;
}
