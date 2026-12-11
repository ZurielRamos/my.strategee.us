import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';

/**
 * Lee el valor original del formulario multipart ("true" / "false"). Se usa obj[key] porque
 * la conversión implícita de la API ya habría convertido el texto "false" en true.
 */
export const toBoolean = ({ obj, key }: { obj: Record<string, unknown>; key: string }) => {
    const raw = obj[key];
    return raw === 'true' || raw === true ? true : raw === 'false' || raw === false ? false : raw;
};

/** Reglas de recapmeeting: nombre obligatorio y descripción de máximo 300 caracteres. */
export class CreateClientDto {
    @ApiProperty({ maxLength: 100 })
    @IsString()
    @IsNotEmpty()
    @MaxLength(100)
    name: string;

    @ApiProperty({ maxLength: 300 })
    @IsString()
    @IsNotEmpty()
    @MaxLength(300)
    description: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @Transform(toBoolean)
    @IsBoolean()
    isActive?: boolean;
}

export class UpdateClientDto extends PartialType(CreateClientDto) { }

export class ListClientsDto {
    @ApiProperty({ required: false, description: 'Busca en nombre y descripción' })
    @IsOptional()
    @IsString()
    @MaxLength(100)
    search?: string;

    @ApiProperty({ required: false, enum: ['all', 'active', 'inactive'], default: 'all' })
    @IsOptional()
    @IsIn(['all', 'active', 'inactive'])
    status?: 'all' | 'active' | 'inactive';

    @ApiProperty({ required: false, default: 1 })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    page?: number;

    @ApiProperty({ required: false, default: 20 })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    limit?: number;
}
