import { TestBed } from '@angular/core/testing';
import { HTTP_INTERCEPTORS, HttpClient, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { OnboardingDemoInterceptor } from './onboarding-demo.interceptor';
import { OnboardingDemoService } from './onboarding-demo.service';
import { RequestType } from '../requests/models/request.model';

describe('OnboardingDemoInterceptor', () => {
    let http: HttpClient;
    let httpMock: HttpTestingController;
    let demo: OnboardingDemoService;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(withInterceptorsFromDi()),
                provideHttpClientTesting(),
                { provide: HTTP_INTERCEPTORS, useClass: OnboardingDemoInterceptor, multi: true }
            ]
        });
        http = TestBed.inject(HttpClient);
        httpMock = TestBed.inject(HttpTestingController);
        demo = TestBed.inject(OnboardingDemoService);
    });

    afterEach(() => {
        demo.deactivate();
        httpMock.verify();
    });

    it('deja pasar las peticiones cuando el modo práctica está inactivo', () => {
        http.post('/api/v1/requests', { type: RequestType.VACATION, details: {} }).subscribe();
        httpMock.expectOne('/api/v1/requests').flush({});
    });

    it('no envía al backend la creación de solicitudes en modo práctica', (done) => {
        demo.activate();
        const details = { startDate: '2030-01-07', endDate: '2030-01-12' };

        http.post<any>('/api/v1/requests', { type: RequestType.VACATION, details }).subscribe(created => {
            expect(created.status).toBe('PENDING');
            expect(created.details.calculatedDays).toBe(6);
            httpMock.expectNone('/api/v1/requests');
            done();
        });
    });

    it('cuenta de lunes a sábado e ignora domingos', (done) => {
        demo.activate();
        http.post<any>('/api/v1/requests', {
            type: RequestType.VACATION,
            details: { startDate: '2030-01-07', endDate: '2030-01-14' }
        }).subscribe(created => {
            expect(created.details.calculatedDays).toBe(7);
            done();
        });
    });

    it('lista primero la solicitud creada durante la práctica', (done) => {
        demo.activate();
        const created = demo.createRequest(RequestType.VACATION, { startDate: '2030-02-04', endDate: '2030-02-05' });

        http.get<any>('/api/v1/requests/my-requests?page=1&limit=20&order=DESC').subscribe(res => {
            expect(res.data[0].id).toBe(created.id);
            expect(res.meta.total).toBe(4);
            done();
        });
    });

    it('filtra la lista de ejemplo por estado', (done) => {
        demo.activate();
        http.get<any>('/api/v1/requests/my-requests', { params: { status: 'APPROVED' } }).subscribe(res => {
            expect(res.data.length).toBe(1);
            expect(res.data.every((r: any) => r.status === 'APPROVED')).toBeTrue();
            done();
        });
    });

    it('simula un saldo de vacaciones elegible', (done) => {
        demo.activate();
        http.get<any>('/api/v1/vacations/my-balance').subscribe(balance => {
            expect(balance.isEligible).toBeTrue();
            expect(balance.availableBalance).toBe(15);
            done();
        });
    });

    it('no intercepta otras rutas en modo práctica', () => {
        demo.activate();
        http.get('/api/v1/notifications').subscribe();
        httpMock.expectOne('/api/v1/notifications').flush([]);
    });

    describe('perfil', () => {
        it('agrega contactos de emergencia sin llamar al backend y los lista', (done) => {
            demo.activate();
            const dto = { name: 'Juan Pérez', relationship: 'Hermano', phone: '3001112233' };

            http.post<any>('/api/v1/emergency-contacts/my', dto).subscribe(created => {
                expect(created.name).toBe('Juan Pérez');
                expect(demo.didWrite('emergency-contact')).toBeTrue();
                http.get<any[]>('/api/v1/emergency-contacts/my').subscribe(list => {
                    expect(list.length).toBe(2);
                    expect(list[list.length - 1].id).toBe(created.id);
                    done();
                });
            });
        });

        it('no envía al backend la edición de datos de contacto y la registra', (done) => {
            demo.activate();
            expect(demo.didWrite('contact-info')).toBeFalse();
            http.patch('/api/v1/employees/my-contact-info', { phone: '3000000000' }).subscribe(() => {
                expect(demo.didWrite('contact-info')).toBeTrue();
                done();
            });
        });

        it('elimina contactos solo en memoria', (done) => {
            demo.activate();
            http.delete('/api/v1/emergency-contacts/my/910001').subscribe(() => {
                http.get<any[]>('/api/v1/emergency-contacts/my').subscribe(list => {
                    expect(list.length).toBe(0);
                    done();
                });
            });
        });

        it('responde con salud y bitácora de ejemplo', (done) => {
            demo.activate();
            http.get<any>('/api/v1/employee-health/my').subscribe(health => {
                expect(health.bloodType).toBe('O+');
                http.get<any[]>('/api/v1/employees/my-contact-info/logs').subscribe(logs => {
                    expect(logs.length).toBe(1);
                    done();
                });
            });
        });

        it('limpia contactos y escrituras al terminar la práctica', () => {
            demo.activate();
            demo.addEmergencyContact({ name: 'X', relationship: 'Y', phone: '3000000000' });
            demo.deactivate();
            expect(demo.didWrite('emergency-contact')).toBeFalse();
            expect(demo.getEmergencyContacts().length).toBe(0);
        });
    });

    describe('baúl de contraseñas', () => {
        it('lista carpetas y credenciales de ejemplo', (done) => {
            demo.activate();
            http.get<any[]>('/api/v1/password-vault/vaults').subscribe(vaults => {
                expect(vaults.length).toBe(2);
                http.get<any>('/api/v1/password-vault/credentials?limit=1000').subscribe(res => {
                    expect(res.data.length).toBe(1);
                    expect(res.data[0].vault.id).toBe('demo-vault-1');
                    done();
                });
            });
        });

        it('crea carpeta y credencial sin tocar el backend', (done) => {
            demo.activate({ employeeId: 'emp-1', firstName: 'Ana', lastName: 'Ruiz' });
            http.post<any>('/api/v1/password-vault/vaults', { name: 'Marketing' }).subscribe(vault => {
                expect(vault.id).toMatch(/^demo-new-vault/);
                expect(vault.ownerId).toBe('emp-1');
                expect(demo.didWrite('vault')).toBeTrue();

                http.post<any>('/api/v1/password-vault/credentials', { title: 'Canva', vaultId: vault.id, password: 'x' }).subscribe(cred => {
                    expect(cred.id).toMatch(/^demo-new-cred/);
                    expect(cred.vault.name).toBe('Marketing');
                    expect(demo.didWrite('credential')).toBeTrue();

                    http.get<any>(`/api/v1/password-vault/credentials/${cred.id}`).subscribe(detail => {
                        expect(detail.password).toBe('x');
                        expect(detail.owner.firstName).toBe('Ana');
                        done();
                    });
                });
            });
        });

        it('responde el registro de accesos de ejemplo', (done) => {
            demo.activate();
            http.get<any[]>('/api/v1/password-vault/credentials/demo-cred-1/access-logs').subscribe(logs => {
                expect(logs.length).toBe(2);
                done();
            });
        });

        it('elimina una carpeta junto con sus credenciales', (done) => {
            demo.activate();
            http.delete('/api/v1/password-vault/vaults/demo-vault-1').subscribe(() => {
                http.get<any>('/api/v1/password-vault/credentials').subscribe(res => {
                    expect(res.data.length).toBe(0);
                    done();
                });
            });
        });

        it('no intercepta el baúl fuera del modo práctica', () => {
            http.get('/api/v1/password-vault/vaults').subscribe();
            httpMock.expectOne('/api/v1/password-vault/vaults').flush([]);
        });
    });

    describe('tareas', () => {
        it('lista primero el tablero de ejemplo y sus tareas', (done) => {
            demo.activate();
            http.get<any[]>('/api/v1/boards').subscribe(boards => {
                expect(boards[0].id).toBe('demo-board-1');
                expect(boards[0].lists.map((l: any) => l.name)).toEqual(['Por hacer', 'En curso', 'Hechas']);
                http.get<any[]>('/api/v1/tasks', { params: { boardId: 'demo-board-1' } }).subscribe(tasks => {
                    expect(tasks.length).toBe(2);
                    done();
                });
            });
        });

        it('crea la tarea en la primera lista pendiente y la marca como escritura', (done) => {
            demo.activate();
            http.post<any>('/api/v1/tasks', { boardId: 'demo-board-1', title: 'Llamar al cliente' }).subscribe(task => {
                expect(task.id).toMatch(/^demo-new-task/);
                expect(task.listId).toBe('demo-list-todo');
                expect(task.status).toBe('pending');
                expect(demo.didWrite('task')).toBeTrue();
                done();
            });
        });

        it('al mover a una lista de hechas la tarea queda hecha', (done) => {
            demo.activate();
            const task = demo.createTask({ boardId: 'demo-board-1', title: 'X' })!;
            http.patch<any>(`/api/v1/tasks/${task.id}`, { listId: 'demo-list-done', position: 0 }).subscribe(updated => {
                expect(updated.status).toBe('done');
                expect(updated.completedAt).not.toBeNull();
                done();
            });
        });

        it('no confunde /tasks con otras rutas que terminan igual', () => {
            demo.activate();
            http.get('/api/v1/google-workspace/tasks').subscribe();
            httpMock.expectOne('/api/v1/google-workspace/tasks').flush([]);
        });

        it('restaura el tablero seleccionado al terminar la práctica', () => {
            localStorage.setItem('tasks.selectedBoardId', 'real-board');
            demo.activate();
            localStorage.setItem('tasks.selectedBoardId', 'demo-board-1');
            demo.deactivate();
            expect(localStorage.getItem('tasks.selectedBoardId')).toBe('real-board');
            localStorage.removeItem('tasks.selectedBoardId');
        });
    });

    describe('red de seguridad', () => {
        it('bloquea escrituras no simuladas durante la práctica', (done) => {
            demo.activate();
            http.post<any>('/api/v1/notifications/read-all', {}).subscribe(res => {
                expect(res).toEqual({});
                httpMock.expectNone('/api/v1/notifications/read-all');
                done();
            });
        });

        it('deja pasar la sesión y el progreso del tutorial', () => {
            demo.activate();
            http.post('/api/v1/auth/refresh', {}).subscribe();
            http.put('/api/v1/onboarding/progress', {}).subscribe();
            httpMock.expectOne('/api/v1/auth/refresh').flush({});
            httpMock.expectOne('/api/v1/onboarding/progress').flush({});
        });
    });

    describe('elegibilidad según el contrato', () => {
        it('contrato laboral: vacaciones y días obsequiados disponibles', (done) => {
            demo.activate(undefined, { vacation: true, gifted: true });
            http.get<any>('/api/v1/vacations/my-balance').subscribe(vacation => {
                expect(vacation.isEligible).toBeTrue();
                done();
            });
        });

        it('prestación de servicios: sin vacaciones y con días obsequiados', (done) => {
            demo.activate(undefined, { vacation: false, gifted: true });
            http.get<any>('/api/v1/vacations/my-balance').subscribe(vacation => {
                expect(vacation.isEligible).toBeFalse();
                expect(vacation.availableBalance).toBe(0);
                http.get<any>('/api/v1/gifted-days/my-balance').subscribe(gifted => {
                    expect(gifted.isEligible).toBeTrue();
                    expect(gifted.availableDays).toBe(2);
                    done();
                });
            });
        });

        it('prestación de servicios: el historial de ejemplo no incluye vacaciones', (done) => {
            demo.activate(undefined, { vacation: false, gifted: true });
            http.get<any>('/api/v1/requests/my-requests').subscribe(res => {
                const types = res.data.map((r: any) => r.type);
                expect(types).not.toContain('VACATION');
                expect(types).toContain('GIFTED_DAY_USAGE');
                done();
            });
        });

        it('sin contrato activo: solo el permiso de ejemplo', (done) => {
            demo.activate(undefined, { vacation: false, gifted: false });
            http.get<any>('/api/v1/requests/my-requests').subscribe(res => {
                expect(res.data.map((r: any) => r.type)).toEqual(['ORDINARY_PERMISSION']);
                done();
            });
        });

        it('una solicitud de días obsequiados creada en la práctica calcula sus días', (done) => {
            demo.activate(undefined, { vacation: false, gifted: true });
            http.post<any>('/api/v1/requests', {
                type: RequestType.GIFTED_DAY_USAGE,
                details: { startDate: '2030-01-07', endDate: '2030-01-09', reason: 'Descanso' }
            }).subscribe(created => {
                expect(created.details.days).toBe(3);
                done();
            });
        });
    });
});
