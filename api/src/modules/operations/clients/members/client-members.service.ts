import { randomUUID } from 'crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RecapApiService } from '../../recap/recap-api.service';
import { ClientsService } from '../clients.service';
import { ClientMember } from './entities/client-member.entity';
import { AddClientMembersDto, ClientMemberStatus } from './dto/client-member.dto';

/** Asistente externo tal como lo devuelve ms_sync_client_members / ms_add_client_members. */
export interface RecapMemberRow {
    id: string;
    client_id: string;
    user_id: string;
    own_user_id: string | null;
    state: string;
    user_state: string;
    email: string;
    firstname: string | null;
    lastname: string | null;
    telephone: string | null;
    account_state: string;
    img_url: string | null;
}

export type ClientMemberView = ClientMember & { name: string; status: ClientMemberStatus };

export function toMemberFields(row: RecapMemberRow) {
    return {
        recapClientId: Number(row.client_id),
        recapUserId: Number(row.user_id),
        recapOwnerId: row.own_user_id ? Number(row.own_user_id) : null,
        email: row.email,
        firstName: row.firstname ?? '',
        lastName: row.lastname ?? '',
        phone: row.telephone || null,
        photoUrl: row.img_url || null,
        isAccountActive: row.account_state === '1',
        isDisabled: row.user_state === '1',
        isLicenseExpired: row.state === '0',
    };
}

/** Los campos que se comparan para decidir si hay que actualizar una fila local. */
const COMPARED = ['clientId', 'recapUserId', 'recapOwnerId', 'email', 'firstName', 'lastName', 'phone', 'photoUrl', 'isAccountActive', 'isDisabled', 'isLicenseExpired'] as const;

/**
 * Miembros (asistentes externos) de un cliente. Igual que los clientes, recapmeeting aplica las
 * reglas y guarda el cambio; aquí se lee la copia local y se actualiza con la respuesta.
 */
@Injectable()
export class ClientMembersService {
    constructor(
        @InjectRepository(ClientMember)
        private readonly memberRepository: Repository<ClientMember>,
        private readonly clientsService: ClientsService,
        private readonly recap: RecapApiService,
    ) { }

    async list(clientId: string): Promise<ClientMemberView[]> {
        await this.clientsService.findOne(clientId);
        const members = await this.memberRepository.find({ where: { clientId }, order: { createdAt: 'DESC', email: 'ASC' } });
        return members.map((member) => this.toView(member));
    }

    /** Invita por correo a nuevos miembros. Todo o nada: si un correo no es válido o ya existe, no se agrega ninguno. */
    async add(email: string, clientId: string, dto: AddClientMembersDto): Promise<ClientMemberView[]> {
        const client = await this.clientsService.findOne(clientId);
        const rows = await this.recap.call<RecapMemberRow[]>('ms_add_client_members', email, {
            client_id: client.recapId,
            emails: dto.emails,
        }, 120_000);
        const saved: ClientMember[] = [];
        for (const row of rows) {
            saved.push((await this.upsertRow(row, client.id)).member);
        }
        return saved.map((member) => this.toView(member));
    }

    async remove(email: string, clientId: string, memberId: string): Promise<void> {
        const member = await this.memberRepository.findOne({ where: { id: memberId, clientId } });
        if (!member) {
            throw new NotFoundException(`Miembro con ID ${memberId} no encontrado`);
        }
        await this.recap.call('ms_remove_client_member', email, { member_id: member.recapId }, 60_000);
        await this.memberRepository.delete(member.id);
    }

    /** Inserta o actualiza la copia local de un miembro (escrituras de la interfaz). */
    async upsertRow(row: RecapMemberRow, localClientId: string): Promise<{ member: ClientMember; outcome: 'created' | 'updated' | 'unchanged' }> {
        const existing = await this.memberRepository.findOne({ where: { recapId: Number(row.id) } });
        const change = this.diff(row, localClientId, existing);
        if (change.outcome !== 'unchanged') {
            await this.memberRepository.save(change.member);
        }
        return change;
    }

    /** Compara una fila de recapmeeting con la copia local y devuelve la entidad lista para guardar. */
    diff(row: RecapMemberRow, localClientId: string, existing: ClientMember | null): { member: ClientMember; outcome: 'created' | 'updated' | 'unchanged' } {
        const recapId = Number(row.id);
        const { recapClientId: _recapClientId, ...memberFields } = toMemberFields(row);
        const fields = { clientId: localClientId, ...memberFields };
        if (!existing) {
            return { member: this.memberRepository.create({ id: randomUUID(), recapId, ...fields }), outcome: 'created' };
        }
        if (COMPARED.every((key) => (existing[key] ?? null) === (fields[key] ?? null))) {
            return { member: existing, outcome: 'unchanged' };
        }
        return { member: Object.assign(existing, fields), outcome: 'updated' };
    }

    toView(member: ClientMember): ClientMemberView {
        const name = `${member.firstName} ${member.lastName}`.trim();
        const status: ClientMemberStatus = member.isDisabled ? 'disabled' : member.isAccountActive ? 'active' : 'pending';
        return Object.assign(member, { name, status });
    }
}

