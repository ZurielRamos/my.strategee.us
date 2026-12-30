import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface ManagedArea {
    id: string;
    name: string;
}

/** Áreas de las que el empleado es encargado (pueden aprobar o rechazar las solicitudes de sus empleados). */
@Injectable({ providedIn: 'root' })
export class ManagedAreasService {
    private readonly apiUrl = `${environment.apiUrl}/departments/managed-by-me`;

    constructor(private http: HttpClient) {}

    getMine(): Observable<ManagedArea[]> {
        return this.http.get<ManagedArea[]>(this.apiUrl);
    }
}
