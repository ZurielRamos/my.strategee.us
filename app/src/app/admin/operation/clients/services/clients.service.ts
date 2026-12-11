import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, of, timer } from 'rxjs';
import { catchError, distinctUntilChanged, map, switchMap, takeWhile } from 'rxjs/operators';
import { environment } from 'src/environments/environment';
import { Client, ClientFormValue, ClientMember, ClientsPage, ClientStatusFilter, SyncResult } from '../models/client.model';

@Injectable({
    providedIn: 'root'
})
export class ClientsService {
    private readonly apiUrl = `${environment.apiUrl}/clients`;

    constructor(private http: HttpClient) { }

    getPage(page: number, limit: number, search: string, status: ClientStatusFilter): Observable<ClientsPage> {
        let params = new HttpParams().set('page', page).set('limit', limit).set('status', status);
        if (search.trim()) {
            params = params.set('search', search.trim());
        }
        return this.http.get<ClientsPage>(this.apiUrl, { params });
    }

    create(value: ClientFormValue, logo: File): Observable<Client> {
        return this.http.post<Client>(this.apiUrl, this.toFormData(value, logo));
    }

    update(id: string, value: ClientFormValue, logo?: File | null): Observable<Client> {
        return this.http.patch<Client>(`${this.apiUrl}/${id}`, this.toFormData(value, logo));
    }

    getById(id: string): Observable<Client> {
        return this.http.get<Client>(`${this.apiUrl}/${id}`);
    }

    getSyncStatus(): Observable<{ initialized: boolean; running: boolean }> {
        return this.http.get<{ initialized: boolean; running: boolean }>(`${this.apiUrl}/sync/status`);
    }

    /**
     * Emite true mientras la importación inicial desde Recapmeeting no ha terminado (consulta cada 3 s)
     * y false cuando termina; luego se completa. Si no se puede consultar, emite false para no bloquear.
     */
    watchInitialSync(): Observable<boolean> {
        return timer(0, 3000).pipe(
            switchMap(() => this.getSyncStatus().pipe(
                map(status => !status.initialized),
                catchError(() => of(false))
            )),
            distinctUntilChanged(),
            takeWhile(syncing => syncing, true)
        );
    }

    sync(): Observable<SyncResult | { running: true }> {
        return this.http.post<SyncResult | { running: true }>(`${this.apiUrl}/sync`, {});
    }

    getMembers(clientId: string): Observable<ClientMember[]> {
        return this.http.get<ClientMember[]>(`${this.apiUrl}/${clientId}/members`);
    }

    /** Invita por correo; recapmeeting rechaza todo si algún correo no es válido o ya está registrado. */
    addMembers(clientId: string, emails: string[]): Observable<ClientMember[]> {
        return this.http.post<ClientMember[]>(`${this.apiUrl}/${clientId}/members`, { emails });
    }

    removeMember(clientId: string, memberId: string): Observable<void> {
        return this.http.delete<void>(`${this.apiUrl}/${clientId}/members/${memberId}`);
    }

    private toFormData(value: ClientFormValue, logo?: File | null): FormData {
        const form = new FormData();
        form.append('name', value.name.trim());
        form.append('description', value.description.trim());
        if (value.isActive !== undefined) {
            form.append('isActive', String(value.isActive));
        }
        if (logo) {
            form.append('logo', logo);
        }
        return form;
    }
}
