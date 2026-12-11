import {
    BadGatewayException,
    HttpException,
    Injectable,
    Logger,
    ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const DEFAULT_TIMEOUT_MS = 30_000;

interface RecapResponse<T> {
    result: boolean;
    Response?: T;
    message?: string;
}

/**
 * Cliente HTTP de los endpoints ms_* de recapmeeting (ApisController).
 * Cada llamada va firmada con la API key compartida. Si se indica el correo, recapmeeting
 * ejecuta la acción en nombre de ese usuario; sin correo solo sirve para procesos del sistema.
 * Los números de la respuesta se devuelven como texto, igual que en MinutesService.
 */
@Injectable()
export class RecapApiService {
    private readonly logger = new Logger(RecapApiService.name);

    constructor(private readonly configService: ConfigService) { }

    private get baseUrl(): string {
        return (this.configService.get<string>('RECAPMEETING_API_URL') || 'https://recapmeeting.com/apis').replace(/\/+$/, '');
    }

    call<T>(endpoint: string, email: string | null, params: Record<string, unknown> = {}, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<T> {
        const body = new URLSearchParams();
        if (email) {
            body.set('user_email', email);
        }
        this.appendForm(body, params);
        return this.request<T>(endpoint, body, timeoutMs);
    }

    /** Envía un formulario multipart (campos y archivos). */
    callMultipart<T>(endpoint: string, form: FormData, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<T> {
        return this.request<T>(endpoint, form, timeoutMs);
    }

    private async request<T>(endpoint: string, body: URLSearchParams | FormData, timeoutMs: number): Promise<T> {
        const apiKey = this.configService.get<string>('RECAPMEETING_API_KEY');
        if (!apiKey) {
            throw new ServiceUnavailableException('La integración con recapmeeting no está configurada');
        }

        let res: Response;
        try {
            res = await fetch(`${this.baseUrl}/${endpoint}`, {
                method: 'POST',
                headers: { 'X-Api-Key': apiKey, Accept: 'application/json' },
                body,
                signal: AbortSignal.timeout(timeoutMs),
            });
        } catch (error) {
            this.logger.error(`Error al contactar recapmeeting (${endpoint}): ${error}`);
            throw new BadGatewayException('No se pudo contactar a recapmeeting');
        }

        let json: RecapResponse<T>;
        try {
            json = (await res.json()) as RecapResponse<T>;
        } catch {
            this.logger.warn(`recapmeeting respondió ${res.status} sin JSON en ${endpoint}`);
            throw new BadGatewayException('recapmeeting devolvió una respuesta inválida');
        }

        if (!res.ok || !json.result) {
            const status = res.ok ? 400 : res.status;
            if (status === 401) {
                this.logger.error('recapmeeting rechazó la API key (RECAPMEETING_API_KEY / ApisController::MS_API_KEY)');
                throw new ServiceUnavailableException('La integración con recapmeeting no está autorizada');
            }
            throw new HttpException(json.message || 'recapmeeting rechazó la solicitud', status >= 400 && status < 600 ? status : 502);
        }
        return this.stringifyIds(json.Response) as T;
    }

    /** Serializa objetos y arreglos con la notación de corchetes que entiende PHP: a[0][b]=1 */
    private appendForm(body: URLSearchParams, value: unknown, prefix = ''): void {
        if (value === undefined || value === null) {
            return;
        }
        if (Array.isArray(value)) {
            if (value.length === 0 && prefix) {
                body.append(prefix, '');
            }
            value.forEach((item, index) => this.appendForm(body, item, `${prefix}[${index}]`));
            return;
        }
        if (typeof value === 'object') {
            for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
                this.appendForm(body, item, prefix ? `${prefix}[${key}]` : key);
            }
            return;
        }
        body.append(prefix, String(value));
    }

    private stringifyIds(value: any): any {
        if (typeof value === 'number') {
            return String(value);
        }
        if (Array.isArray(value)) {
            return value.map((item) => this.stringifyIds(item));
        }
        if (value && typeof value === 'object') {
            return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, this.stringifyIds(item)]));
        }
        return value;
    }
}
