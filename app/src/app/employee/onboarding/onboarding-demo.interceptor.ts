import { Injectable } from '@angular/core';
import {
    HttpEvent, HttpHandler, HttpInterceptor, HttpParams, HttpRequest, HttpResponse
} from '@angular/common/http';
import { Observable, delay, of } from 'rxjs';
import { OnboardingDemoService } from './onboarding-demo.service';
import { Request, RequestStatus, RequestType } from '../requests/models/request.model';

const SIMULATED_LATENCY_MS = 120;

/**
 * Durante el tutorial responde con datos de ejemplo y nunca deja pasar la
 * creación de solicitudes al backend. Fuera del modo práctica no hace nada.
 * Debe registrarse ANTES que AuthInterceptor.
 */
@Injectable()
export class OnboardingDemoInterceptor implements HttpInterceptor {
    constructor(private demo: OnboardingDemoService) { }

    intercept(req: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
        if (!this.demo.isActive) return next.handle(req);

        const path = req.url.split('?')[0].replace(/\/+$/, '');
        const body = this.resolve(req, path);
        if (body === undefined) return next.handle(req);

        return of(new HttpResponse({ status: req.method === 'POST' ? 201 : 200, body })).pipe(
            delay(SIMULATED_LATENCY_MS)
        );
    }

    /** Devuelve el cuerpo simulado o undefined si la petición debe seguir al backend. */
    private resolve(req: HttpRequest<unknown>, path: string): unknown {
        if (req.method === 'GET') {
            if (path.endsWith('/requests/my-requests')) return this.paginate(req.params);
            if (path.endsWith('/vacations/my-balance')) return this.demo.getVacationBalance();
            if (path.endsWith('/compensated-time/my-balance')) return this.demo.getCompensatedBalance();
            if (path.endsWith('/gifted-days/my-balance')) return this.demo.getGiftedDaysBalance();
            if (/\/benefits\/allocations\/[^/]+$/.test(path)) return this.demo.getBenefitAllocations();
            return undefined;
        }

        if (req.method === 'POST' && path.endsWith('/requests')) {
            const dto = (req.body ?? {}) as { type: RequestType; details?: Record<string, any> };
            return this.demo.createRequest(dto.type, dto.details ?? {});
        }

        return undefined;
    }

    private paginate(params: HttpParams) {
        const type = params.get('type') as RequestType | null;
        const status = params.get('status') as RequestStatus | null;
        const order = params.get('order') === 'ASC' ? 1 : -1;
        const page = Number(params.get('page') ?? 1);
        const limit = Number(params.get('limit') ?? 20);

        const filtered: Request[] = this.demo.getRequests()
            .filter(r => (!type || r.type === type) && (!status || r.status === status))
            .sort((a, b) => order * (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()));

        const start = (page - 1) * limit;
        return {
            data: filtered.slice(start, start + limit),
            meta: { page, limit, total: filtered.length, totalPages: Math.max(1, Math.ceil(filtered.length / limit)) }
        };
    }
}
