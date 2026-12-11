import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PositionsService } from './positions.service';
import { PositionsController } from './positions.controller';
import { Position } from './entities/position.entity';
import { Employee } from '../../core/employees/entities/employee.entity';
import { BenefitAllocation } from '../../core/benefits/entities/benefit-allocation.entity';
import { Contract } from '../../core/contracts/entities/contract.entity';

@Module({
    imports: [
        TypeOrmModule.forFeature([Position, Contract, Employee, BenefitAllocation]),
    ],
    controllers: [PositionsController],
    providers: [PositionsService],
    exports: [PositionsService],
})
export class PositionsModule { }
