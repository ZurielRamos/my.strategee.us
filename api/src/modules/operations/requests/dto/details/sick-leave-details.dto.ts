// requests/dto/details/sick-leave-details.dto.ts
import { IsDateString, IsNotEmpty, IsUrl, IsString } from 'class-validator';

export class SickLeaveDetailsDto {
    @IsDateString()
    @IsNotEmpty()
    startDate: string; // YYYY-MM-DD

    @IsDateString()
    @IsNotEmpty()
    endDate: string;   // YYYY-MM-DD

    @IsString()
    @IsNotEmpty()
    @IsUrl()
    attachmentUrl: string; // Comprobante de la EPS/ARL (obligatorio)
}