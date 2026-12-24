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
});
