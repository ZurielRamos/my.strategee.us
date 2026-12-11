import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RecapApiService } from './recap-api.service';
import { RecapSyncState } from './entities/recap-sync-state.entity';

/** Infraestructura común de la migración desde recapmeeting: cliente de la API y cursores de sincronización. */
@Global()
@Module({
    imports: [TypeOrmModule.forFeature([RecapSyncState])],
    providers: [RecapApiService],
    exports: [RecapApiService, TypeOrmModule],
})
export class RecapModule { }
