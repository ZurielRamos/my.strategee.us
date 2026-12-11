import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Client } from './entities/client.entity';
import { ClientsController } from './clients.controller';
import { ClientsService } from './clients.service';
import { ClientsSyncService } from './clients-sync.service';
import { ClientsSyncScheduler } from './clients-sync.scheduler';
import { ClientMember } from './members/entities/client-member.entity';
import { ClientMembersController } from './members/client-members.controller';
import { ClientMembersService } from './members/client-members.service';
import { ClientMembersSyncService } from './members/client-members-sync.service';

@Module({
    imports: [TypeOrmModule.forFeature([Client, ClientMember])],
    controllers: [ClientsController, ClientMembersController],
    providers: [ClientsService, ClientsSyncService, ClientsSyncScheduler, ClientMembersService, ClientMembersSyncService],
    exports: [ClientsService, ClientsSyncService],
})
export class ClientsModule { }
