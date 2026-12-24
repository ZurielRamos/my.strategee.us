import { IsDateString, IsOptional, IsNotEmpty, IsString, IsBoolean, MaxLength } from 'class-validator';

export class OrdinaryPermissionDetailsDto {
    // 1. Confirmación de compromisos (Ahora permite false)
    @IsBoolean()
    isUpToDate: boolean;

    // ... (fechas y motivo se mantienen igual)
    @IsDateString()
    @IsNotEmpty()
    exitDateTime: string;

    @IsDateString()
    @IsNotEmpty()
    returnDateTime: string;

    // Rango de fechas: el horario (salida/regreso) aplica a cada día
    @IsOptional()
    @IsDateString()
    startDate?: string;

    @IsOptional()
    @IsDateString()
    endDate?: string;

    @IsString()
    @IsNotEmpty()
    @MaxLength(500)
    reason: string;

    @IsString()
    @IsNotEmpty()
    @MaxLength(500)
    makeupProposal: string;
}