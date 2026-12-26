import { IsDateString, IsNotEmpty, IsString, IsOptional, IsUrl, Matches } from 'class-validator';

export class MedicalAppointmentDetailsDto {
    @IsDateString()
    @IsNotEmpty()
    exitDateTime: string; // ISO 8601

    @IsDateString()
    @IsNotEmpty()
    returnDateTime: string; // ISO 8601

    @IsOptional()
    @IsString()
    @IsUrl() // Valida que sea una URL válida si se envía
    attachmentUrl?: string; // Opcional al crear, obligatorio para cerrar el caso (regla futura)

    /** Hora local de salida y de regreso (HH:MM), para validar el horario permitido */
    @IsOptional()
    @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
    exitTime?: string;

    @IsOptional()
    @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
    returnTime?: string;
}
