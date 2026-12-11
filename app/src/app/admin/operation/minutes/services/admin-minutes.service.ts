import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { MinuteListItem } from '../../../../employee/minutes/models/minute.model';

export type AdminMinuteStatus = 'all' | 'finished' | 'drafts';

export interface AdminMinutesPage {
    items: MinuteListItem[];
    total: number;
    page: number;
    limit: number;
}

export interface AdminMinutesFilter {
    search?: string;
    status?: AdminMinuteStatus;
    clientId?: string;
    projectId?: string;
}

@Injectable({ providedIn: 'root' })
export class AdminMinutesService {
    private readonly apiUrl = `${environment.apiUrl}/minutes`;

    constructor(private http: HttpClient) { }

    getPage(page: number, limit: number, filter: AdminMinutesFilter): Observable<AdminMinutesPage> {
        let params = new HttpParams().set('page', page).set('limit', limit).set('status', filter.status ?? 'all');
        if (filter.search?.trim()) params = params.set('search', filter.search.trim());
        if (filter.clientId) params = params.set('client_id', filter.clientId);
        if (filter.projectId) params = params.set('project_id', filter.projectId);
        return this.http.get<AdminMinutesPage>(`${this.apiUrl}/admin`, { params });
    }

    /** Revisa todas las actas en Recapmeeting y copia las que cambiaron. */
    sync(): Observable<{ created: number; updated: number; removed: number } | { running: true }> {
        return this.http.post<{ created: number; updated: number; removed: number } | { running: true }>(`${this.apiUrl}/sync`, {});
    }
}
