import { IsString, IsNotEmpty, IsOptional, IsArray, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateDepartmentDto {
    @ApiProperty({ description: 'Nombre del área o departamento', example: 'Recursos Humanos' })
    @IsString()
    @IsNotEmpty()
    name: string;

    @ApiPropertyOptional({ description: 'Código de centro de costos', example: 'CC-001' })
    @IsString()
    @IsOptional()
    costCenterCode?: string;

    @ApiPropertyOptional({ description: 'Descripción del área o departamento', example: 'Área encargada de la gestión del talento humano' })
    @IsString()
    @IsOptional()
    description?: string;

    @ApiPropertyOptional({
        description: 'IDs de los empleados encargados del área. Pueden ver y aprobar o rechazar las solicitudes de los empleados del área. Si se omite en una actualización, no cambia.',
        type: [String],
    })
    @IsOptional()
    @IsArray()
    @IsUUID('all', { each: true })
    managerIds?: string[];
}
