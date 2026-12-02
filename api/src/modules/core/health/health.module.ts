import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EmployeeHealth } from './entities/employee-health.entity';
import { HealthService } from './health.service';
import { HealthController } from './health.controller';
import { IamModule } from '@modules/iam/iam.module';

@Module({
    imports: [TypeOrmModule.forFeature([EmployeeHealth]), IamModule],
    controllers: [HealthController],
    providers: [HealthService],
    exports: [HealthService],
})
export class HealthModule { }
