import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsDateString, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class GiftedDayUsageDetailsDto {
    @ApiProperty({ description: 'Fecha de inicio del disfrute (YYYY-MM-DD)' })
    @IsDateString()
    startDate: string;

    @ApiProperty({ description: 'Fecha de fin del disfrute (YYYY-MM-DD)' })
    @IsDateString()
    endDate: string;

    @ApiProperty({ description: 'Cantidad de días a disfrutar (0.5 para medio día)', example: 1 })
    @IsNumber()
    @Min(0.5)
    days: number;

    @ApiProperty({ description: 'Medio día: solo con un único día (startDate = endDate); descuenta 0.5', required: false })
    @IsOptional()
    @IsBoolean()
    halfDay?: boolean;

    @ApiProperty({ description: 'Razón del disfrute', example: 'Descanso personal' })
    @IsString()
    reason: string;

    @ApiProperty({ description: 'Balance después de la solicitud', required: false })
    @IsOptional()
    @IsNumber()
    balanceAfter?: number;
}
