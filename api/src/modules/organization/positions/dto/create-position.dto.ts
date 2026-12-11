import { IsString, IsNotEmpty, IsEnum, IsInt, IsOptional, Min, Max, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { RiskLevel } from '../enums/risk-level.enum';
import { PositionBenefitDto } from './position-benefit.dto';

export class CreatePositionDto {
    @ApiProperty({ description: 'Nombre del cargo', example: 'Desarrollador Backend Senior' })
    @IsString()
    @IsNotEmpty()
    name: string;

    @ApiProperty({ description: 'Nivel de riesgo ARL', enum: RiskLevel, example: RiskLevel.I })
    @IsEnum(RiskLevel)
    @IsNotEmpty()
    riskLevel: RiskLevel;

    @ApiProperty({ description: 'Límite de IDO (%) por defecto para los empleados del cargo', example: 90, required: false })
    @IsOptional()
    @IsInt()
    @Min(0)
    @Max(99)
    idoLimit?: number;

    @ApiProperty({ description: 'Beneficios y cupo mensual para los empleados del cargo', type: [PositionBenefitDto], required: false })
    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => PositionBenefitDto)
    benefits?: PositionBenefitDto[];
}
