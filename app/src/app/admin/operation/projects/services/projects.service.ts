import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, of, timer } from 'rxjs';
import { catchError, distinctUntilChanged, map, switchMap, takeWhile } from 'rxjs/operators';
import { environment } from 'src/environments/environment';
import {
    Project, ProjectFormValue, ProjectMember, ProjectMemberCandidate, ProjectsPage, ProjectStatusFilter
} from '../models/project.model';

@Injectable({
    providedIn: 'root'
})
export class ProjectsService {
    private readonly apiUrl = `${environment.apiUrl}/projects`;

    constructor(private http: HttpClient) { }

    getPage(page: number, limit: number, search: string, status: ProjectStatusFilter, clientId?: string): Observable<ProjectsPage> {
        let params = new HttpParams().set('page', page).set('limit', limit).set('status', status);
        if (search.trim()) params = params.set('search', search.trim());
        if (clientId) params = params.set('clientId', clientId);
        return this.http.get<ProjectsPage>(this.apiUrl, { params });
    }

    getById(id: string): Observable<Project> {
        return this.http.get<Project>(`${this.apiUrl}/${id}`);
    }

    create(value: ProjectFormValue, logo: File): Observable<Project> {
        return this.http.post<Project>(this.apiUrl, this.toFormData(value, logo));
    }

    update(id: string, value: Partial<ProjectFormValue>, logo?: File | null): Observable<Project> {
        return this.http.patch<Project>(`${this.apiUrl}/${id}`, this.toFormData(value, logo));
    }

    sync(): Observable<unknown> {
        return this.http.post(`${this.apiUrl}/sync`, {});
    }

    /** true mientras la importación inicial de proyectos no ha terminado (consulta cada 3 s); luego false y se completa. */
    watchInitialSync(): Observable<boolean> {
        return timer(0, 3000).pipe(
            switchMap(() => this.http.get<{ initialized: boolean }>(`${this.apiUrl}/sync/status`).pipe(
                map(status => !status.initialized),
                catchError(() => of(false))
            )),
            distinctUntilChanged(),
            takeWhile(syncing => syncing, true)
        );
    }

    getMembers(projectId: string): Observable<ProjectMember[]> {
        return this.http.get<ProjectMember[]>(`${this.apiUrl}/${projectId}/members`);
    }

    getCandidates(projectId: string): Observable<ProjectMemberCandidate[]> {
        return this.http.get<ProjectMemberCandidate[]>(`${this.apiUrl}/${projectId}/members/candidates`);
    }

    addMembers(projectId: string, userIds: number[]): Observable<ProjectMember[]> {
        return this.http.post<ProjectMember[]>(`${this.apiUrl}/${projectId}/members`, { userIds });
    }

    removeMember(projectId: string, memberId: string): Observable<void> {
        return this.http.delete<void>(`${this.apiUrl}/${projectId}/members/${memberId}`);
    }

    private toFormData(value: Partial<ProjectFormValue>, logo?: File | null): FormData {
        const form = new FormData();
        if (value.clientId !== undefined) form.append('clientId', value.clientId);
        if (value.name !== undefined) form.append('name', value.name.trim());
        if (value.description !== undefined) form.append('description', value.description.trim());
        if (value.startNumber !== undefined) form.append('startNumber', String(value.startNumber));
        if (value.emailCopies !== undefined) form.append('emailCopies', value.emailCopies.join(','));
        if (value.isActive !== undefined) form.append('isActive', String(value.isActive));
        if (logo) form.append('logo', logo);
        return form;
    }
}
