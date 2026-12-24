import { Injectable } from '@angular/core';
import { BenefitAllocation, BenefitType } from '../../admin/employees/models/benefit-allocation.model';
import { CompensatedTimeBalance } from '../requests/models/compensated-time-balance.model';
import { GiftedDaysBalance } from '../requests/models/gifted-days-balance.model';
import { Request, RequestStatus, RequestType } from '../requests/models/request.model';
import { VacationBalance } from '../requests/models/vacation-balance.model';

const DEMO_EMPLOYEE_ID = 'demo-employee';

/**
 * Estado y datos de ejemplo del modo práctica.
 * Mientras `isActive` es true, OnboardingDemoInterceptor responde con estos datos
 * y bloquea cualquier escritura de solicitudes hacia el backend.
 */
@Injectable({ providedIn: 'root' })
export class OnboardingDemoService {
    private active = false;
    private createdRequests: Request[] = [];
    private nextId = 900001;

    get isActive(): boolean {
        return this.active;
    }

    activate(): void {
        this.createdRequests = [];
        this.active = true;
    }

    deactivate(): void {
        this.active = false;
        this.createdRequests = [];
    }

    getVacationBalance(): VacationBalance {
        return {
            rateApplied: 15,
            totalAccrued: 18,
            totalUsed: 3,
            breakdown: { taken: 3, compensated: 0, settled: 0, adjustments: 0 },
            pendingReserved: 0,
            realBalance: 15,
            availableBalance: 15,
            isEligible: true
        };
    }

    getCompensatedBalance(): CompensatedTimeBalance {
        return {
            totalAccumulated: 16,
            totalUsed: 0,
            breakdown: { accumulated: 16, used: 0, expired: 0, adjustments: 0 },
            pendingReserved: 0,
            realBalance: 16,
            availableBalance: 16,
            realBalanceInDays: 2,
            availableBalanceInDays: 2
        };
    }

    getGiftedDaysBalance(): GiftedDaysBalance {
        return { totalAccrued: 2, totalDays: 2, availableDays: 2, pendingDays: 0, isEligible: true };
    }

    getBenefitAllocations(): BenefitAllocation[] {
        const make = (id: number, benefitType: BenefitType, monthlyQuota: number): BenefitAllocation => ({
            id, employeeId: DEMO_EMPLOYEE_ID, benefitType, monthlyQuota, usedDays: 0, availableDays: monthlyQuota
        });
        return [
            make(900101, BenefitType.REMOTE_SATURDAY, 2),
            make(900102, BenefitType.HOME_OFFICE, 4),
            make(900103, BenefitType.WORKCATION, 1)
        ];
    }

    /** Solicitudes de ejemplo + las creadas durante la práctica (más recientes primero). */
    getRequests(): Request[] {
        return [...this.createdRequests, ...this.seedRequests()];
    }

    createRequest(type: RequestType, details: Record<string, any>): Request {
        const now = new Date().toISOString();
        const enrichedDetails = { ...details };
        if (type === RequestType.VACATION && details['startDate'] && details['endDate']) {
            enrichedDetails['calculatedDays'] = this.countDaysExcludingSundays(details['startDate'], details['endDate']);
        }
        const request: Request = {
            id: this.nextId++,
            type,
            status: RequestStatus.PENDING,
            details: enrichedDetails,
            employeeId: DEMO_EMPLOYEE_ID,
            createdAt: now,
            updatedAt: now
        };
        this.createdRequests.unshift(request);
        return request;
    }

    private countDaysExcludingSundays(start: string, end: string): number {
        const current = new Date(`${start}T00:00:00`);
        const last = new Date(`${end}T00:00:00`);
        let count = 0;
        while (current <= last) {
            if (current.getDay() !== 0) count++;
            current.setDate(current.getDate() + 1);
        }
        return count;
    }

    private seedRequests(): Request[] {
        const day = 24 * 60 * 60 * 1000;
        const iso = (offsetDays: number, hour = 9) => {
            const d = new Date(Date.now() + offsetDays * day);
            d.setHours(hour, 0, 0, 0);
            return d.toISOString();
        };
        const dateOnly = (offsetDays: number) => iso(offsetDays).split('T')[0];

        return [
            {
                id: 900003,
                type: RequestType.ORDINARY_PERMISSION,
                status: RequestStatus.PENDING,
                details: {
                    exitDateTime: iso(2, 15),
                    returnDateTime: iso(2, 17),
                    durationHours: 2,
                    reason: 'Trámite personal (ejemplo)'
                },
                employeeId: DEMO_EMPLOYEE_ID,
                createdAt: iso(-1),
                updatedAt: iso(-1)
            },
            {
                id: 900002,
                type: RequestType.VACATION,
                status: RequestStatus.APPROVED,
                details: { startDate: dateOnly(20), endDate: dateOnly(24), calculatedDays: 5 },
                employeeId: DEMO_EMPLOYEE_ID,
                createdAt: iso(-6),
                updatedAt: iso(-5)
            },
            {
                id: 900001,
                type: RequestType.VACATION,
                status: RequestStatus.REJECTED,
                details: { startDate: dateOnly(5), endDate: dateOnly(7), calculatedDays: 3 },
                reviewerComment: 'Coincide con el cierre del proyecto. Propón nuevas fechas (ejemplo).',
                employeeId: DEMO_EMPLOYEE_ID,
                createdAt: iso(-12),
                updatedAt: iso(-11)
            }
        ];
    }
}
