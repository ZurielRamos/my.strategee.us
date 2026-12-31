import { BadRequestException } from '@nestjs/common';
import { GiftedDaysService } from './gifted-days.service';
import { ContractType } from '@modules/core/contracts/enums/contract-type.enum';
import { RequestType } from '../requests/enums/request-type.enum';
import { RequestStatus } from '../requests/enums/request-status.enum';

const setup = (contractType: ContractType | null, ledgerDays: number[] = [], pendingDays: number[] = []) => {
    const ledger: any = { find: jest.fn(async () => ledgerDays.map((days) => ({ days }))) };
    const requests: any = {
        findAllByEmployee: jest.fn(async () => ({
            data: pendingDays.map((days) => ({ type: RequestType.GIFTED_DAY_USAGE, status: RequestStatus.PENDING, details: { days } })),
        })),
    };
    const contracts: any = { findEmploymentInfo: jest.fn(async () => (contractType ? { type: contractType, startDate: new Date('2025-01-01') } : null)) };
    const settings: any = { getSettings: jest.fn(async () => ({ vacationDaysServiceContract: 15 })) };
    return new GiftedDaysService(ledger, requests, contracts, settings);
};

describe('GiftedDaysService: contratos laborales', () => {
    it.each([ContractType.INDEFINITE_TERM, ContractType.FIXED_TERM])('%s puede usar días obsequiados', async (type) => {
        const service = setup(type);
        await expect(service.validateEligibility('e')).resolves.toBeUndefined();
        expect((await service.getEmployeeBalance('e')).isEligible).toBe(true);
    });

    it.each([ContractType.INDEFINITE_TERM, ContractType.FIXED_TERM])('%s: solo cuentan los días obsequiados por un administrador', async (type) => {
        // Sin devengado automático: el saldo es la suma del historial (otorgamientos, usos, ajustes)
        const balance = await setup(type, [3, 2, -1]).getEmployeeBalance('e');
        expect(balance).toMatchObject({ totalAccrued: 0, totalDays: 4, availableDays: 4, pendingDays: 0, isEligible: true });
    });

    it('sin días otorgados, el saldo es 0 y sigue siendo elegible', async () => {
        const balance = await setup(ContractType.INDEFINITE_TERM).getEmployeeBalance('e');
        expect(balance).toMatchObject({ totalDays: 0, availableDays: 0, isEligible: true });
    });

    it('las solicitudes pendientes (incluido medio día) se descuentan del disponible', async () => {
        const balance = await setup(ContractType.FIXED_TERM, [5], [1, 0.5]).getEmployeeBalance('e');
        expect(balance).toMatchObject({ totalDays: 5, pendingDays: 1.5, availableDays: 3.5 });
    });

    it('un contrato de servicios sigue devengando automáticamente', async () => {
        const balance = await setup(ContractType.SERVICE_PROVISION_OVER_ONE_MONTH).getEmployeeBalance('e');
        expect(balance.isEligible).toBe(true);
        expect(balance.totalAccrued).toBeGreaterThan(0);
    });

    it('sin contrato activo no es elegible', async () => {
        const service = setup(null);
        await expect(service.validateEligibility('e')).rejects.toBeInstanceOf(BadRequestException);
        expect((await service.getEmployeeBalance('e')).isEligible).toBe(false);
    });
});
