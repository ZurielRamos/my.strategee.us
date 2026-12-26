import { Injectable } from '@angular/core';
import {
    HttpEvent, HttpHandler, HttpInterceptor, HttpParams, HttpRequest, HttpResponse
} from '@angular/common/http';
import { Observable, delay, of } from 'rxjs';
import { OnboardingDemoService } from './onboarding-demo.service';
import { Request, RequestStatus, RequestType } from '../requests/models/request.model';

const SIMULATED_LATENCY_MS = 120;

/** Escrituras que sí deben llegar al backend durante la práctica (sesión y progreso del tutorial). */
const WRITE_ALLOWLIST = [/\/auth\//, /\/onboarding\//];
const WRITE_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE'];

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
        let body = this.resolve(req, path);
        if (body === undefined) {
            // Red de seguridad: durante la práctica ninguna escritura no simulada llega al backend.
            const isWrite = WRITE_METHODS.includes(req.method);
            if (!isWrite || WRITE_ALLOWLIST.some(rule => rule.test(path))) return next.handle(req);
            body = {};
        }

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
            if (path.endsWith('/emergency-contacts/my')) return this.demo.getEmergencyContacts();
            if (path.endsWith('/employee-health/my')) return this.demo.getHealth();
            if (path.endsWith('/employees/my-contact-info/logs')) return this.demo.getContactInfoLogs();
            return this.resolveVault(req.method, path, req.body) ?? this.resolveTasks(req.method, path, req.body, req.params);
        }

        // Perfil: ninguna escritura llega al backend durante la práctica.
        if (req.method === 'PATCH' && path.endsWith('/employees/my-contact-info')) {
            this.demo.markWrite('contact-info');
            return {};
        }
        if (req.method === 'POST' && path.endsWith('/emergency-contacts/my')) {
            return this.demo.addEmergencyContact(req.body as { name: string; relationship: string; phone: string; email?: string });
        }
        if (req.method === 'DELETE' && /\/emergency-contacts\/my\/\d+$/.test(path)) {
            this.demo.removeEmergencyContact(Number(path.split('/').pop()));
            return null;
        }
        if (req.method === 'PUT' && path.endsWith('/employee-health/my')) {
            this.demo.markWrite('health');
            return { ...this.demo.getHealth(), ...(req.body as object) };
        }

        const vaultBody = this.resolveVault(req.method, path, req.body);
        if (vaultBody !== undefined) return vaultBody;


        if (req.method === 'POST' && path.endsWith('/requests')) {
            const dto = (req.body ?? {}) as { type: RequestType; details?: Record<string, any> };
            return this.demo.createRequest(dto.type, dto.details ?? {});
        }

        // Tableros y tareas (se evalúa al final para no tapar las rutas anteriores).
        return this.resolveTasks(req.method, path, req.body, req.params);
    }

    /** Baúl de contraseñas: lectura y escritura simuladas en memoria. */
    private resolveVault(method: string, path: string, body: unknown): unknown {
        const base = '/password-vault';
        if (!path.includes(base)) return undefined;
        const tail = path.slice(path.indexOf(base) + base.length);

        let m: RegExpMatchArray | null;
        if (tail === '/vaults') {
            if (method === 'GET') return this.demo.getVaults();
            if (method === 'POST') return this.demo.createVault(body as any);
        } else if ((m = tail.match(/^\/vaults\/([^/]+)$/))) {
            if (method === 'GET') return this.demo.getVault(m[1]);
            if (method === 'PATCH') return this.demo.updateVault(m[1], body as any);
            if (method === 'DELETE') { this.demo.deleteVault(m[1]); return null; }
        } else if (tail === '/credentials') {
            if (method === 'GET') return this.demo.getCredentialList();
            if (method === 'POST') return this.demo.createCredential(body as any);
        } else if ((m = tail.match(/^\/credentials\/([^/]+)\/access-logs$/))) {
            if (method === 'GET') return this.demo.getAccessLogs(m[1]);
        } else if ((m = tail.match(/^\/credentials\/([^/]+)$/))) {
            if (method === 'GET') return this.demo.getCredential(m[1]);
            if (method === 'PATCH') return this.demo.updateCredential(m[1], body as any);
            if (method === 'DELETE') { this.demo.deleteCredential(m[1]); return null; }
        }
        return undefined;
    }

    /** Tableros y tareas. Se compara la ruta relativa a /api/v1 para no confundir /tasks con otras rutas. */
    private resolveTasks(method: string, path: string, body: any, params: HttpParams): unknown {
        const rel = path.match(/\/api\/v1(\/.*)$/)?.[1];
        if (!rel) return undefined;

        let m: RegExpMatchArray | null;
        if (rel === '/tasks') {
            if (method === 'GET') return this.demo.getTasks(params.get('boardId'));
            if (method === 'POST') return this.demo.createTask(body);
        } else if ((m = rel.match(/^\/tasks\/([^/]+)$/))) {
            if (method === 'PATCH') return this.demo.updateTask(m[1], body);
            if (method === 'DELETE') { this.demo.deleteTask(m[1]); return null; }
        } else if (rel === '/boards') {
            if (method === 'GET') return this.demo.getBoards();
            if (method === 'POST') return this.demo.createBoard(body?.name ?? '');
        } else if (rel === '/boards/share-options') {
            if (method === 'GET') return { users: [], departments: [] };
        } else if ((m = rel.match(/^\/boards\/lists\/([^/]+)$/))) {
            if (method === 'PATCH') return this.demo.updateList(m[1], body ?? {});
            if (method === 'DELETE') { this.demo.deleteList(m[1], params.get('moveToListId') ?? undefined); return null; }
        } else if ((m = rel.match(/^\/boards\/([^/]+)\/members$/))) {
            if (method === 'GET') return this.demo.getBoardMembers();
        } else if ((m = rel.match(/^\/boards\/([^/]+)\/lists$/))) {
            if (method === 'POST') return this.demo.createList(m[1], body?.name ?? '', !!body?.isDone);
        } else if ((m = rel.match(/^\/boards\/([^/]+)\/shares$/))) {
            if (method === 'PUT') return {};
        } else if ((m = rel.match(/^\/boards\/([^/]+)$/))) {
            if (method === 'PATCH') return this.demo.updateBoard(m[1], body ?? {});
            if (method === 'DELETE') { this.demo.deleteBoard(m[1]); return null; }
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
