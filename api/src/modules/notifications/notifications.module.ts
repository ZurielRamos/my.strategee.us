import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SmarterModule } from '@modules/infrastructure/smarter/smarter.module';
import { Notification } from './entities/notification.entity';
import { User } from '@modules/iam/users/entities/user.entity';
import { DeviceToken } from './entities/device-token.entity';
import { Request } from '@modules/operations/requests/entities/request.entity';
import { Employee } from '@modules/core/employees/entities/employee.entity';
import { EmployeeSettings } from '@modules/core/employees/entities/employee-settings.entity';
import { NotificationsService } from './notifications.service';
import { DeviceTokenService } from './device-token.service';
import { PushNotificationService } from './push-notification.service';
import { NotificationsController } from './notifications.controller';
import { PushSettingsController } from './push-settings.controller';
import { RequestStatusListener } from './listeners/request-status.listener';
import { RequestCreatedListener } from './listeners/request-created.listener';
import { DepartmentsModule } from '@modules/organization/departments/departments.module';
import { NotificationCreatedListener } from './listeners/notification-created.listener';
import { NotificationsCleanupScheduler } from './schedulers/notifications-cleanup.scheduler';
import { TokenCleanupScheduler } from './schedulers/token-cleanup.scheduler';

@Module({
    imports: [
        SmarterModule,
        DepartmentsModule,
        TypeOrmModule.forFeature([Notification, DeviceToken, Request, Employee, EmployeeSettings, User]),
    ],
    providers: [
        NotificationsService,
        DeviceTokenService,
        PushNotificationService,
        RequestStatusListener,
        RequestCreatedListener,
        NotificationCreatedListener,
        NotificationsCleanupScheduler,
        TokenCleanupScheduler,
    ],
    controllers: [NotificationsController, PushSettingsController],
    exports: [NotificationsService, DeviceTokenService],
})
export class NotificationsModule {}
