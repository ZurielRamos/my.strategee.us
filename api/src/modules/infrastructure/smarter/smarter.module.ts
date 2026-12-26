import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { SmarterConfig } from './entities/smarter-config.entity';
import { NotificationWhatsappTemplate } from './entities/notification-whatsapp-template.entity';
import { SmarterService } from './smarter.service';
import { SmarterController } from './smarter.controller';

@Module({
    imports: [TypeOrmModule.forFeature([SmarterConfig, NotificationWhatsappTemplate]), HttpModule],
    controllers: [SmarterController],
    providers: [SmarterService],
    exports: [SmarterService],
})
export class SmarterModule {}
