import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

/** Valor mostrado mientras la variable de entorno no esté definida. */
const pending = (label: string) => `[${label}]`;

/**
 * Datos del Responsable del Tratamiento que se insertan en los Términos y Condiciones
 * y en la Política de Datos. Se leen de variables de entorno (.env) y son públicos
 * por naturaleza: los documentos legales se muestran sin autenticación.
 */
@ApiTags('Legal (public)')
@Controller('public/legal-config')
export class LegalConfigController {
    @Get()
    @ApiOperation({ summary: 'Datos del Responsable usados en los documentos legales' })
    getConfig() {
        const env = process.env;
        return {
            brand: env.LEGAL_BRAND?.trim() || 'My Strategee',
            legalName: env.LEGAL_NAME?.trim() || pending('RAZÓN SOCIAL DEL RESPONSABLE'),
            nit: env.LEGAL_NIT?.trim() || pending('NIT'),
            address: env.LEGAL_ADDRESS?.trim() || pending('DIRECCIÓN DEL DOMICILIO PRINCIPAL'),
            city: env.LEGAL_CITY?.trim() || pending('CIUDAD DEL DOMICILIO PRINCIPAL'),
            privacyEmail: env.LEGAL_PRIVACY_EMAIL?.trim() || pending('CORREO PARA CONSULTAS Y RECLAMOS SOBRE DATOS PERSONALES'),
            phone: env.LEGAL_PHONE?.trim() || pending('TELÉFONO DE CONTACTO'),
        };
    }
}
