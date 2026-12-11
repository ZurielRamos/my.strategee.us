import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ClientFilterDto {
    @ApiProperty({ required: false, description: 'Cliente de recapmeeting' })
    @IsOptional()
    @IsString()
    @Matches(/^\d+$/)
    client_id?: string;
}

export class ListMinutesDto extends ClientFilterDto {
    @ApiProperty({ required: false, default: 1 })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    page?: number;

    @ApiProperty({ required: false, description: 'Proyecto de recapmeeting' })
    @IsOptional()
    @IsString()
    @Matches(/^\d+$/)
    project_id?: string;
}

/** Listado del panel de administración. */
export class AdminListMinutesDto extends ListMinutesDto {
    @ApiProperty({ required: false, default: 20 })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(100)
    limit?: number;

    @ApiProperty({ required: false, description: 'Número del acta, texto del acta o autor' })
    @IsOptional()
    @IsString()
    @MaxLength(100)
    search?: string;

    @ApiProperty({ required: false, enum: ['all', 'finished', 'drafts'], default: 'all' })
    @IsOptional()
    @IsIn(['all', 'finished', 'drafts'])
    status?: 'all' | 'finished' | 'drafts';
}
