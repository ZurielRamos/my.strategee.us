import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
    ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsEmail, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, Min,
} from 'class-validator';
import { toBoolean } from '../../clients/dto/client.dto';

/** "a@b.co, c@d.co" → ['a@b.co', 'c@d.co']; también acepta una lista. */
const toEmailList = ({ obj, key }: { obj: Record<string, unknown>; key: string }) => {
    const raw = obj[key];
    if (raw === undefined || raw === null) return raw;
    return (Array.isArray(raw) ? raw : String(raw).split(','))
        .map((email) => String(email).trim().toLowerCase())
        .filter(Boolean);
};

/** Reglas de recapmeeting: nombre único por cliente, descripción de máximo 300 caracteres y número inicial mayor a cero. */
export class CreateProjectDto {
    @ApiProperty({ description: 'Cliente (id local)' })
    @IsUUID()
    clientId: string;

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

    @ApiProperty({ required: false, default: 1, description: 'Número con el que empieza la numeración de las actas' })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1, { message: 'El número del acta debe ser mayor a cero.' })
    startNumber?: number;

    @ApiProperty({ required: false, type: [String], description: 'Correos en copia de cada acta (lista o texto separado por comas)' })
    @IsOptional()
    @Transform(toEmailList)
    @IsArray()
    @ArrayMaxSize(50)
    @IsEmail({}, { each: true, message: 'Correo de copia no válido.' })
    emailCopies?: string[];
}

export class UpdateProjectDto extends PartialType(CreateProjectDto) {
    @ApiProperty({ required: false })
    @IsOptional()
    @Transform(toBoolean)
    @IsBoolean()
    isActive?: boolean;
}

export class ListProjectsDto {
    @ApiProperty({ required: false, description: 'Busca en nombre, descripción y cliente' })
    @IsOptional()
    @IsString()
    @MaxLength(100)
    search?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsUUID()
    clientId?: string;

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

    @ApiProperty({ required: false, default: 24 })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    limit?: number;
}

/** Usuarios de recapmeeting (ids de los candidatos) que tendrán acceso a las actas del proyecto. */
export class AddProjectMembersDto {
    @ApiProperty({ type: [Number] })
    @IsArray()
    @ArrayMinSize(1, { message: 'Se debe seleccionar mínimo un usuario.' })
    @ArrayMaxSize(200)
    @Type(() => Number)
    @IsInt({ each: true })
    @Min(1, { each: true })
    userIds: number[];
}

