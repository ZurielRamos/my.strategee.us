import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEmail } from 'class-validator';

/** Correos de las personas a invitar como miembros del cliente (máximo 50 a la vez, como en recapmeeting). */
export class AddClientMembersDto {
    @ApiProperty({ type: [String], example: ['persona@cliente.com'] })
    @Transform(({ obj }) =>
        (Array.isArray(obj.emails) ? obj.emails : String(obj.emails ?? '').split(','))
            .map((email: unknown) => String(email).trim().toLowerCase())
            .filter(Boolean))
    @IsArray()
    @ArrayMinSize(1, { message: 'Por favor ingrese un correo.' })
    @ArrayMaxSize(50, { message: 'Se pueden agregar máximo 50 correos a la vez.' })
    @IsEmail({}, { each: true, message: 'Ingrese una dirección de correo electrónico válida.' })
    emails: string[];
}

export type ClientMemberStatus = 'active' | 'pending' | 'disabled';
