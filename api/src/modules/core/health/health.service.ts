import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EmployeeHealth } from './entities/employee-health.entity';

@Injectable()
export class HealthService {
    constructor(
        @InjectRepository(EmployeeHealth)
        private readonly repo: Repository<EmployeeHealth>,
    ) { }

    /** Retorna null si el empleado aún no tiene información de salud registrada. */
    findByEmployee(employeeId: string): Promise<EmployeeHealth | null> {
        return this.repo.findOne({ where: { employeeId } });
    }
}
