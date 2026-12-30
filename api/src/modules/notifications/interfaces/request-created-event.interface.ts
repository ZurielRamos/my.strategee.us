import { Request } from '@modules/operations/requests/entities/request.entity';

/** Se emite como 'request.created' cuando un empleado registra una solicitud. */
export interface RequestCreatedEvent {
    request: Request;
}
