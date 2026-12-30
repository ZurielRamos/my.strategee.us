import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DepartmentsService } from './departments.service';
import { DepartmentsController } from './departments.controller';
import { Department } from './entities/department.entity';
import { DepartmentManager } from './entities/department-manager.entity';
import { Employee } from '@modules/core/employees/entities/employee.entity';

@Module({
    imports: [
        TypeOrmModule.forFeature([Department, DepartmentManager, Employee]),
    ],
    controllers: [DepartmentsController],
    providers: [DepartmentsService],
    exports: [DepartmentsService],
})
export class DepartmentsModule { }
