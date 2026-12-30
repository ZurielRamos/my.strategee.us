import { IsArray, IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, IsUrl, Length, Matches } from 'class-validator';

/** Valores con los que se puede llenar una variable de la plantilla. */
export const TEMPLATE_VARIABLE_SOURCES = ['employeeFirstName', 'employeeFullName', 'title', 'message', 'requestType', 'reviewerComment', 'requesterName'] as const;
export type TemplateVariableSource = (typeof TEMPLATE_VARIABLE_SOURCES)[number];

/**
 * Valores para los botones URL con variable ({{1}}) de la plantilla. El texto reemplaza la
 * variable de la URL del botón. Los botones de respuesta rápida y de URL fija no necesitan valor.
 */
export const TEMPLATE_BUTTON_SOURCES = ['route', 'requestId', 'notificationId'] as const;
export type TemplateButtonSource = (typeof TEMPLATE_BUTTON_SOURCES)[number];

export class UpdateSmarterConfigDto {
    @IsOptional()
    @IsUrl({ require_tld: false })
    apiUrl?: string;

    @IsOptional()
    @IsString()
    @IsNotEmpty()
    slug?: string;

    /** Si se omite o viene vacío se conserva el token actual. */
    @IsOptional()
    @IsString()
    apiToken?: string;

    @IsOptional()
    @IsString()
    inboxId?: string | null;

    @IsOptional()
    @Matches(/^\d{1,4}$/)
    defaultCountryCode?: string;

    @IsOptional()
    @IsBoolean()
    enabled?: boolean;
}

export class UpsertNotificationTemplateDto {
    @IsString()
    @IsNotEmpty()
    templateName: string;

    @IsOptional()
    @IsString()
    @Length(2, 20)
    languageCode?: string;

    @IsArray()
    @IsIn(TEMPLATE_VARIABLE_SOURCES, { each: true })
    variables: TemplateVariableSource[];

    @IsOptional()
    @IsArray()
    @IsIn(TEMPLATE_BUTTON_SOURCES, { each: true })
    buttons?: TemplateButtonSource[];

    @IsOptional()
    @IsBoolean()
    enabled?: boolean;
}
