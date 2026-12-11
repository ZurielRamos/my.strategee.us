import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, EntityManager, In } from 'typeorm';
import { Position } from './entities/position.entity';
import { CreatePositionDto } from './dto/create-position.dto';
import { UpdatePositionDto } from './dto/update-position.dto';
import { BenefitType } from '../../core/benefits/enums/benefit-type.enum';
import { Employee } from '../../core/employees/entities/employee.entity';
import { EmployeeStatus } from '../../core/employees/enums/employee-status.enum';
import { BenefitAllocation } from '../../core/benefits/entities/benefit-allocation.entity';
import { Contract } from '../../core/contracts/entities/contract.entity';
import { DependencyConflictException, EntityDependency } from '@common/exceptions/dependency-conflict.exception';

@Injectable()
export class PositionsService {
    constructor(
        @InjectRepository(Position)
        private readonly positionsRepository: Repository<Position>,
        @InjectRepository(Contract)
        private readonly contractsRepository: Repository<Contract>,
    ) { }

    async create(createPositionDto: CreatePositionDto): Promise<Position> {
        const position = this.positionsRepository.create(createPositionDto);
        return this.positionsRepository.save(position);
    }

    async findAll(): Promise<Position[]> {
        return this.positionsRepository.find();
    }

    async findOne(id: string): Promise<Position> {
        const position = await this.positionsRepository.findOne({
            where: { id }
        });
        if (!position) {
            throw new NotFoundException(`Cargo con ID ${id} no encontrado`);
        }
        return position;
    }

    async update(id: string, updatePositionDto: UpdatePositionDto): Promise<Position> {
        const position = await this.positionsRepository.findOne({
            where: { id }
        });
        
        if (!position) {
            throw new NotFoundException(`Cargo con ID ${id} no encontrado`);
        }

        const oldIdoLimit = position.idoLimit;
        const oldBenefits = position.benefits ?? [];

        await this.positionsRepository.manager.transaction(async (manager) => {
            await manager.update(Position, id, updatePositionDto);
            const updated = await manager.findOneOrFail(Position, { where: { id } });
            await this.propagateToEmployees(manager, updated, oldIdoLimit, oldBenefits);
        });
        return this.findOne(id);
    }

    /**
     * Propaga el IDO y los beneficios del cargo a sus empleados activos, solo cuando el valor
     * del empleado sigue igual al que tenía el cargo antes del cambio (no fue editado a mano).
     */
    private async propagateToEmployees(
        manager: EntityManager,
        position: Position,
        oldIdoLimit: number,
        oldBenefits: { benefitType: BenefitType; monthlyQuota: number }[],
    ): Promise<void> {
        const scope = { positionId: position.id, status: EmployeeStatus.ACTIVE };

        if (position.idoLimit !== oldIdoLimit) {
            await manager.update(Employee, { ...scope, idoLimit: oldIdoLimit }, { idoLimit: position.idoLimit });
        }

        const oldMap = new Map(oldBenefits.map(b => [b.benefitType, Number(b.monthlyQuota)]));
        const newMap = new Map((position.benefits ?? []).map(b => [b.benefitType, Number(b.monthlyQuota)]));
        const types = new Set<BenefitType>([...oldMap.keys(), ...newMap.keys()]);

        let employeeIds: string[] | undefined;
        for (const type of types) {
            const oldQuota = oldMap.get(type) ?? 0;
            const newQuota = newMap.get(type) ?? 0;
            if (oldQuota === newQuota) continue;

            if (!employeeIds) {
                employeeIds = (await manager.find(Employee, { where: scope, select: ['id'] })).map(e => e.id);
            }
            if (!employeeIds.length) return;

            const allocations = await manager.find(BenefitAllocation, {
                where: { employeeId: In(employeeIds), benefitType: type },
            });
            const byEmployee = new Map(allocations.map(a => [a.employeeId, a]));

            for (const employeeId of employeeIds) {
                const allocation = byEmployee.get(employeeId);
                if (allocation) {
                    if (Number(allocation.monthlyQuota) !== oldQuota) continue; // editado manualmente
                    if (newQuota > 0) {
                        allocation.monthlyQuota = newQuota;
                        await manager.save(allocation);
                    } else {
                        await manager.remove(allocation);
                    }
                } else if (oldQuota === 0 && newQuota > 0) {
                    await manager.save(manager.create(BenefitAllocation, { employeeId, benefitType: type, monthlyQuota: newQuota }));
                }
            }
        }
    }

    async remove(id: string): Promise<void> {
        const position = await this.findOne(id);

        // Check for dependencies
        const dependencies = await this.checkDependencies(id);

        if (dependencies.length > 0) {
            throw new DependencyConflictException(
                'No se puede eliminar el cargo porque está siendo utilizado',
                dependencies,
            );
        }

        await this.positionsRepository.remove(position);
    }

    /**
     * Check if the position has any dependencies (contracts via memorandums)
     */
    private async checkDependencies(positionId: string): Promise<EntityDependency[]> {
        const dependencies: EntityDependency[] = [];

        // Check contracts (via memorandums which reference positions)
        const contracts = await this.contractsRepository
            .createQueryBuilder('contract')
            .innerJoin('contract.memorandums', 'memorandum')
            .where('memorandum.positionId = :positionId', { positionId })
            .take(3)
            .leftJoinAndSelect('contract.employee', 'employee')
            .getMany();

        if (contracts.length > 0) {
            const totalContracts = await this.contractsRepository
                .createQueryBuilder('contract')
                .innerJoin('contract.memorandums', 'memorandum')
                .where('memorandum.positionId = :positionId', { positionId })
                .getCount();

            dependencies.push({
                entity: 'contracts',
                count: totalContracts,
                examples: contracts.map(c =>
                    c.employee ? `Contrato de ${c.employee.firstName} ${c.employee.lastName}` : `Contrato ${c.id}`
                ),
            });
        }

        return dependencies;
    }
}
