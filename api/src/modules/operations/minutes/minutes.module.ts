import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Employee } from '@modules/core/employees/entities/employee.entity';
import { Client } from '../clients/entities/client.entity';
import { Project } from '../projects/entities/project.entity';
import { MinutesController } from './minutes.controller';
import { MinutesService } from './minutes.service';
import { MinutesStoreService } from './minutes-store.service';
import { MinutesSyncService } from './minutes-sync.service';
import { Minute } from './entities/minute.entity';
import { MinuteAttendee } from './entities/minute-attendee.entity';
import { MinuteCommitment } from './entities/minute-commitment.entity';
import { MinuteAttachment } from './entities/minute-attachment.entity';
import { RecapSyncState } from '../recap/entities/recap-sync-state.entity';

@Module({
    imports: [TypeOrmModule.forFeature([Minute, MinuteAttendee, MinuteCommitment, MinuteAttachment, Client, Project, Employee, RecapSyncState])],
    controllers: [MinutesController],
    providers: [MinutesService, MinutesStoreService, MinutesSyncService],
    exports: [MinutesService, MinutesSyncService],
})
export class MinutesModule { }
