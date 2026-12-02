import { ApiProperty } from '@nestjs/swagger';
import {
    ArrayMaxSize,
    ArrayMinSize,
    IsArray,
    IsEnum,
    IsNotEmpty,
    IsOptional,
    IsString,
    MaxLength,
    ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { BloodType } from '../enums/blood-type.enum';

export class HealthItemDto {
    @ApiProperty({ example: 'Penicilina' })
    @IsString() @IsNotEmpty() @MaxLength(150)
    name: string;

    @ApiProperty({ required: false, example: 'Urticaria' })
    @IsOptional() @IsString() @MaxLength(150)
    detail?: string;
}

/** Información de salud: todos los campos son obligatorios (si no hay nada, "Ninguna"). */
export class SubmitHealthDto {
    @ApiProperty({ enum: BloodType }) @IsEnum(BloodType)
    bloodType: BloodType;

    @ApiProperty({ type: [HealthItemDto], description: 'Alergias (o "Ninguna")' })
    @IsArray() @ArrayMinSize(1) @ArrayMaxSize(20)
    @ValidateNested({ each: true }) @Type(() => HealthItemDto)
    allergies: HealthItemDto[];

    @ApiProperty({ type: [HealthItemDto], description: 'Condiciones médicas relevantes (o "Ninguna")' })
    @IsArray() @ArrayMinSize(1) @ArrayMaxSize(20)
    @ValidateNested({ each: true }) @Type(() => HealthItemDto)
    conditions: HealthItemDto[];

    @ApiProperty({ type: [HealthItemDto], description: 'Medicamentos de uso permanente (o "Ninguna")' })
    @IsArray() @ArrayMinSize(1) @ArrayMaxSize(20)
    @ValidateNested({ each: true }) @Type(() => HealthItemDto)
    medications: HealthItemDto[];

    @ApiProperty({ description: 'Otra información importante en una emergencia (o "Ninguna")' })
    @IsString() @IsNotEmpty() @MaxLength(500)
    otherInfo: string;
}
