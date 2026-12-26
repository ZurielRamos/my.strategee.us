import { IsDateString, IsOptional, IsNotEmpty, IsString, IsBoolean, MaxLength, Matches } from 'class-validator';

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

    /** Hora local de salida y de regreso (HH:MM), para validar el horario permitido */
    @IsOptional()
    @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
    exitTime?: string;

    @IsOptional()
    @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
    returnTime?: string;
}
