import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EmployeeHealth } from './entities/employee-health.entity';
import { SubmitHealthDto } from './dto/submit-health.dto';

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

    /** Crea o reemplaza la información de salud del empleado. */
    async upsert(employeeId: string, dto: SubmitHealthDto): Promise<EmployeeHealth> {
        const trim = (items: SubmitHealthDto['allergies']) =>
            items.map((i) => ({ name: i.name.trim(), detail: i.detail?.trim() || null }));
        const entity =
            (await this.repo.findOne({ where: { employeeId } })) ?? this.repo.create({ employeeId });
        entity.bloodType = dto.bloodType;
        entity.allergies = trim(dto.allergies);
        entity.conditions = trim(dto.conditions);
        entity.medications = trim(dto.medications);
        entity.otherInfo = dto.otherInfo.trim();
        return this.repo.save(entity);
    }
}
