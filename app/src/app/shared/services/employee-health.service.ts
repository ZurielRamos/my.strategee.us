import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { EmployeeHealth, UpdateHealthPayload } from '../models/employee-health.model';

@Injectable({ providedIn: 'root' })
export class EmployeeHealthService {
    private readonly apiUrl = `${environment.apiUrl}/employee-health`;

    constructor(private http: HttpClient) { }

    /** Empleado: su propia información (null si aún no la ha registrado). */
    getMine(): Observable<EmployeeHealth | null> {
        return this.http.get<EmployeeHealth | null>(`${this.apiUrl}/my`);
    }

    /** Crea o actualiza la información de salud propia. */
    updateMine(data: UpdateHealthPayload): Observable<EmployeeHealth> {
        return this.http.put<EmployeeHealth>(`${this.apiUrl}/my`, data);
    }

    /** Admin / RR. HH.: la de cualquier empleado. */
    getByEmployee(employeeId: string): Observable<EmployeeHealth | null> {
        return this.http.get<EmployeeHealth | null>(`${this.apiUrl}/employee/${employeeId}`);
    }
}
