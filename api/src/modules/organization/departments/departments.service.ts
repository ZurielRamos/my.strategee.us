import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { Department } from './entities/department.entity';
import { DepartmentManager } from './entities/department-manager.entity';
import { Employee } from '@modules/core/employees/entities/employee.entity';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';

export interface DepartmentManagerSummary {
    id: string;
    firstName: string;
    lastName: string;
}

export type DepartmentWithManagers = Department & { managers: DepartmentManagerSummary[] };

@Injectable()
export class DepartmentsService {
    constructor(
        @InjectRepository(Department)
        private readonly departmentsRepository: Repository<Department>,
        @InjectRepository(DepartmentManager)
        private readonly managersRepository: Repository<DepartmentManager>,
        @InjectRepository(Employee)
        private readonly employeesRepository: Repository<Employee>,
        private readonly dataSource: DataSource,
    ) { }

    async create(createDepartmentDto: CreateDepartmentDto): Promise<DepartmentWithManagers> {
        const { managerIds, ...data } = createDepartmentDto;
        const managers = await this.assertEmployeesExist(managerIds);
        const department = await this.departmentsRepository.save(this.departmentsRepository.create(data));
        if (managers) await this.replaceManagers(department.id, managers);
        return this.findOne(department.id);
    }

    async findAll(): Promise<DepartmentWithManagers[]> {
        const [departments, managers] = await Promise.all([
            this.departmentsRepository.find(),
            this.managersRepository.find({ relations: { employee: true } }),
        ]);
        return departments.map((department) => ({
            ...department,
            managers: managers.filter((m) => m.departmentId === department.id).map((m) => this.summary(m.employee)),
        }));
    }

    async findOne(id: string): Promise<DepartmentWithManagers> {
        const department = await this.departmentsRepository.findOne({ where: { id } });
        if (!department) {
            throw new NotFoundException(`Departamento con ID ${id} no encontrado`);
        }
        const managers = await this.managersRepository.find({ where: { departmentId: id }, relations: { employee: true } });
        return { ...department, managers: managers.map((m) => this.summary(m.employee)) };
    }

    async update(id: string, updateDepartmentDto: UpdateDepartmentDto): Promise<DepartmentWithManagers> {
        const department = await this.departmentsRepository.findOne({ where: { id } });
        if (!department) {
            throw new NotFoundException(`Departamento con ID ${id} no encontrado`);
        }
        const { managerIds, ...data } = updateDepartmentDto;
        const managers = await this.assertEmployeesExist(managerIds);
        if (Object.keys(data).length > 0) {
            await this.departmentsRepository.update(id, data);
        }
        // Solo se reemplazan los encargados si vienen en la petición
        if (managers) await this.replaceManagers(id, managers);
        return this.findOne(id);
    }

    async remove(id: string): Promise<void> {
        const department = await this.departmentsRepository.findOne({ where: { id } });
        if (!department) {
            throw new NotFoundException(`Departamento con ID ${id} no encontrado`);
        }
        // Los encargados se eliminan en cascada (FK)
        await this.departmentsRepository.remove(department);
    }

    /** IDs de las áreas de las que el empleado es encargado. */
    async getManagedDepartmentIds(employeeId: string | null | undefined): Promise<string[]> {
        if (!employeeId) return [];
        const rows = await this.managersRepository.find({ where: { employeeId }, select: { departmentId: true } });
        return rows.map((r) => r.departmentId);
    }

    /** Áreas de las que el empleado es encargado. */
    async findManagedBy(employeeId: string | null | undefined): Promise<Department[]> {
        const ids = await this.getManagedDepartmentIds(employeeId);
        return ids.length ? this.departmentsRepository.find({ where: { id: In(ids) }, order: { name: 'ASC' } }) : [];
    }

    /** IDs de los empleados encargados del área. */
    async getManagerIds(departmentId: string | null | undefined): Promise<string[]> {
        if (!departmentId) return [];
        const rows = await this.managersRepository.find({ where: { departmentId }, select: { employeeId: true } });
        return rows.map((r) => r.employeeId);
    }

    /** true si el empleado es encargado del área indicada. */
    async isManagerOf(employeeId: string | null | undefined, departmentId: string | null | undefined): Promise<boolean> {
        if (!employeeId || !departmentId) return false;
        return this.managersRepository.exists({ where: { employeeId, departmentId } });
    }

    private summary(employee: Employee): DepartmentManagerSummary {
        return { id: employee.id, firstName: employee.firstName, lastName: employee.lastName };
    }

    /** Valida que todos los IDs sean empleados existentes. Devuelve los IDs sin repetir, o undefined si no se enviaron. */
    private async assertEmployeesExist(ids: string[] | undefined): Promise<string[] | undefined> {
        if (ids === undefined) return undefined;
        const unique = [...new Set(ids)];
        if (unique.length === 0) return unique;
        const found = await this.employeesRepository.find({ where: { id: In(unique) }, select: { id: true } });
        if (found.length !== unique.length) {
            throw new BadRequestException('Uno o más encargados no existen.');
        }
        return unique;
    }

    /** Deja exactamente estos encargados en el área (en una transacción). */
    private async replaceManagers(departmentId: string, employeeIds: string[]): Promise<void> {
        await this.dataSource.transaction(async (manager) => {
            const repo = manager.getRepository(DepartmentManager);
            await repo.delete({ departmentId });
            if (employeeIds.length) {
                await repo.insert(employeeIds.map((employeeId) => ({ departmentId, employeeId })));
            }
        });
    }
}
