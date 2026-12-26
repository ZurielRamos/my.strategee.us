import { Injectable } from '@angular/core';
import { BenefitAllocation, BenefitType } from '../../admin/employees/models/benefit-allocation.model';
import { CompensatedTimeBalance } from '../requests/models/compensated-time-balance.model';
import { GiftedDaysBalance } from '../requests/models/gifted-days-balance.model';
import { Request, RequestStatus, RequestType } from '../requests/models/request.model';
import { VacationBalance } from '../requests/models/vacation-balance.model';
import { EmergencyContact } from '../../shared/models/emergency-contact.model';
import { EmployeeHealth } from '../../shared/models/employee-health.model';
import { ContactInfoLog } from '../../admin/employees/services/employees.service';
import { Vault, CreateVaultDto, UpdateVaultDto } from '../password-vault/models/vault.model';
import { Credential, CredentialListItem, CreateCredentialDto, UpdateCredentialDto } from '../password-vault/models/credential.model';
import { AccessLog } from '../password-vault/models/access-log.model';
import { VisibilityLevel } from '../password-vault/models/visibility.model';
import { Board, BoardList, BoardMember, CreateTaskPayload, Task, UpdateTaskPayload } from '../tasks/models/task.model';

/** Claves de localStorage que la práctica puede cambiar; se restauran al terminar. */
const PRESERVED_STORAGE_KEYS = ['tasks.selectedBoardId'];

const DEMO_EMPLOYEE_ID = 'demo-employee';

/** Datos del usuario que hace la práctica; los elementos creados quedan a su nombre. */
/** Lo que el empleado puede solicitar según su contrato; el demo lo replica para no enseñar algo que no tiene. */
export interface DemoEligibility {
    vacation: boolean;
    gifted: boolean;
}

export interface DemoOwner {
    employeeId: string;
    firstName: string;
    lastName: string;
    userId?: string;
    email?: string;
}

/**
 * Estado y datos de ejemplo del modo práctica.
 * Mientras `isActive` es true, OnboardingDemoInterceptor responde con estos datos
 * y bloquea cualquier escritura de solicitudes hacia el backend.
 */
@Injectable({ providedIn: 'root' })
export class OnboardingDemoService {
    private active = false;
    private createdRequests: Request[] = [];
    private nextId = 900001;
    private nextContactId = 910100;
    private contacts: EmergencyContact[] = [];
    private writes = new Set<string>();
    private owner: DemoOwner = { employeeId: DEMO_EMPLOYEE_ID, firstName: 'Tú', lastName: '' };
    private vaults: Vault[] = [];
    private credentials: Credential[] = [];
    private seq = 1;
    private eligibility: DemoEligibility = { vacation: true, gifted: true };
    private boards: Board[] = [];
    private tasks: Task[] = [];
    private savedStorage = new Map<string, string | null>();

    get isActive(): boolean {
        return this.active;
    }

    activate(owner?: DemoOwner, eligibility?: DemoEligibility): void {
        this.createdRequests = [];
        this.contacts = this.seedContacts();
        this.writes.clear();
        this.seq = 1;
        if (owner) this.owner = owner;
        this.eligibility = eligibility ?? { vacation: true, gifted: true };
        this.vaults = this.seedVaults();
        this.credentials = this.seedCredentials();
        this.boards = this.seedBoards();
        this.tasks = this.seedTasks();
        this.savedStorage.clear();
        for (const key of PRESERVED_STORAGE_KEYS) this.savedStorage.set(key, localStorage.getItem(key));
        this.active = true;
    }

    deactivate(): void {
        this.active = false;
        this.createdRequests = [];
        this.contacts = [];
        this.vaults = [];
        this.credentials = [];
        this.boards = [];
        this.tasks = [];
        this.writes.clear();
        for (const [key, value] of this.savedStorage) {
            if (value === null) localStorage.removeItem(key);
            else localStorage.setItem(key, value);
        }
        this.savedStorage.clear();
    }

    // ---- Tareas

    getBoards(): Board[] {
        return this.boards.map(b => ({ ...b, lists: [...b.lists].sort((x, y) => x.position - y.position) }));
    }

    getBoardMembers(): BoardMember[] {
        const name = `${this.owner.firstName} ${this.owner.lastName}`.trim();
        return [{ id: this.userId, name, email: this.owner.email ?? '' }];
    }

    createBoard(name: string): Board {
        const id = `demo-new-board-${this.seq++}`;
        const board: Board = {
            id, name, type: 'custom', isOwner: true, ownerName: this.ownerName, isShared: false, shares: [],
            lists: [
                { id: `${id}-todo`, boardId: id, name: 'Por hacer', position: 0, isDone: false },
                { id: `${id}-done`, boardId: id, name: 'Hechas', position: 1, isDone: true }
            ]
        };
        this.boards.push(board);
        this.markWrite('board');
        return board;
    }

    updateBoard(id: string, changes: { name?: string }): Board | undefined {
        const board = this.boards.find(b => b.id === id);
        if (board && changes.name) board.name = changes.name;
        return board;
    }

    deleteBoard(id: string): void {
        this.boards = this.boards.filter(b => b.id !== id);
        this.tasks = this.tasks.filter(t => t.boardId !== id);
    }

    createList(boardId: string, name: string, isDone = false): BoardList | undefined {
        const board = this.boards.find(b => b.id === boardId);
        if (!board) return undefined;
        const list: BoardList = { id: `demo-new-list-${this.seq++}`, boardId, name, isDone, position: board.lists.length };
        board.lists.push(list);
        return list;
    }

    updateList(listId: string, changes: { name?: string; isDone?: boolean; position?: number }): BoardList | undefined {
        const board = this.boards.find(b => b.lists.some(l => l.id === listId));
        const list = board?.lists.find(l => l.id === listId);
        if (!board || !list) return undefined;
        if (changes.name !== undefined) list.name = changes.name;
        if (changes.isDone !== undefined) {
            list.isDone = changes.isDone;
            this.tasks.filter(t => t.listId === listId).forEach(t => this.applyStatus(t, list));
        }
        if (changes.position !== undefined) {
            const ordered = [...board.lists].sort((a, b) => a.position - b.position).filter(l => l !== list);
            ordered.splice(changes.position, 0, list);
            ordered.forEach((l, i) => (l.position = i));
        }
        return list;
    }

    deleteList(listId: string, moveToListId?: string): void {
        const board = this.boards.find(b => b.lists.some(l => l.id === listId));
        if (!board) return;
        const target = board.lists.find(l => l.id === moveToListId);
        this.tasks = this.tasks.filter(t => t.listId !== listId || !!target);
        if (target) this.tasks.filter(t => t.listId === listId).forEach(t => { t.listId = target.id; this.applyStatus(t, target); });
        board.lists = board.lists.filter(l => l.id !== listId);
    }

    getTasks(boardId: string | null): Task[] {
        return this.tasks.filter(t => t.boardId === boardId).map(t => ({ ...t }));
    }

    createTask(dto: CreateTaskPayload): Task | undefined {
        const board = this.boards.find(b => b.id === dto.boardId);
        if (!board) return undefined;
        const ordered = [...board.lists].sort((a, b) => a.position - b.position);
        const list = ordered.find(l => l.id === dto.listId) ?? ordered.find(l => !l.isDone) ?? ordered[0];
        const now = new Date().toISOString();
        const task: Task = {
            id: `demo-new-task-${this.seq++}`,
            boardId: board.id,
            listId: list.id,
            position: this.tasks.filter(t => t.listId === list.id).length,
            assigneeUserId: dto.assigneeUserId ?? this.userId,
            title: dto.title,
            description: dto.description ?? null,
            dueDate: dto.dueDate ?? null,
            status: list.isDone ? 'done' : 'pending',
            completedAt: list.isDone ? now : null,
            source: 'manual',
            recapCommitmentId: null, recapMinuteId: null, recapMinuteNumber: null, recapClientName: null, recapProjectName: null,
            googleTaskId: null,
            createdAt: now,
            updatedAt: now
        };
        this.tasks.push(task);
        this.markWrite('task');
        return { ...task };
    }

    updateTask(id: string, changes: UpdateTaskPayload): Task | undefined {
        const task = this.tasks.find(t => t.id === id);
        if (!task) return undefined;
        const { listId, position, ...fields } = changes;
        Object.assign(task, fields, { updatedAt: new Date().toISOString() });
        if (listId) {
            const list = this.boards.reduce<BoardList[]>((all, b) => all.concat(b.lists), []).find(l => l.id === listId);
            if (list) {
                task.listId = list.id;
                this.applyStatus(task, list);
            }
        }
        if (position !== undefined) {
            const siblings = this.tasks.filter(t => t.listId === task.listId && t !== task).sort((a, b) => a.position - b.position);
            siblings.splice(position, 0, task);
            siblings.forEach((t, i) => (t.position = i));
        }
        this.markWrite('task');
        return { ...task };
    }

    deleteTask(id: string): void {
        this.tasks = this.tasks.filter(t => t.id !== id);
    }

    private get userId(): string {
        return this.owner.userId ?? this.owner.employeeId;
    }

    private get ownerName(): string {
        return `${this.owner.firstName} ${this.owner.lastName}`.trim();
    }

    private applyStatus(task: Task, list: BoardList): void {
        task.status = list.isDone ? 'done' : 'pending';
        task.completedAt = list.isDone ? (task.completedAt ?? new Date().toISOString()) : null;
    }

    private seedBoards(): Board[] {
        const list = (boardId: string, id: string, name: string, position: number, isDone = false): BoardList =>
            ({ id, boardId, name, position, isDone });
        return [
            {
                // Va primero para que la página lo seleccione al entrar.
                id: 'demo-board-1', name: 'Mi tablero (ejemplo)', type: 'custom', isOwner: true,
                ownerName: this.ownerName, isShared: false, shares: [],
                lists: [
                    list('demo-board-1', 'demo-list-todo', 'Por hacer', 0),
                    list('demo-board-1', 'demo-list-doing', 'En curso', 1),
                    list('demo-board-1', 'demo-list-done', 'Hechas', 2, true)
                ]
            },
            {
                id: 'demo-board-recap', name: 'Recapmeeting', type: 'recapmeeting', isOwner: true,
                ownerName: this.ownerName, isShared: false, shares: [],
                lists: [
                    list('demo-board-recap', 'demo-recap-pending', 'Pendientes', 0),
                    list('demo-board-recap', 'demo-recap-done', 'Hechos', 1, true)
                ]
            }
        ];
    }

    private seedTasks(): Task[] {
        const dateKey = (days: number) => {
            const d = new Date();
            d.setDate(d.getDate() + days);
            return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        };
        const now = new Date().toISOString();
        const base = {
            assigneeUserId: this.userId, description: null, completedAt: null, source: 'manual' as const,
            recapCommitmentId: null, recapMinuteId: null, recapMinuteNumber: null, recapClientName: null, recapProjectName: null,
            googleTaskId: null, createdAt: now, updatedAt: now, status: 'pending' as const
        };
        return [
            { ...base, id: 'demo-task-1', boardId: 'demo-board-1', listId: 'demo-list-todo', position: 0,
              title: 'Preparar informe semanal (ejemplo)', dueDate: dateKey(1) },
            { ...base, id: 'demo-task-2', boardId: 'demo-board-1', listId: 'demo-list-doing', position: 0,
              title: 'Revisar propuesta comercial (ejemplo)', dueDate: null },
            { ...base, id: 'demo-recap-1', boardId: 'demo-board-recap', listId: 'demo-recap-pending', position: 0,
              title: 'Enviar cotización al cliente (ejemplo)', dueDate: dateKey(3), source: 'recapmeeting',
              recapCommitmentId: 1, recapMinuteNumber: '102', recapClientName: 'Cliente Demo', recapProjectName: 'Proyecto Demo' }
        ];
    }

    // ---- Baúl de contraseñas

    getVaults(): Vault[] {
        return [...this.vaults];
    }

    getVault(id: string): Vault | undefined {
        return this.vaults.find(v => v.id === id);
    }

    createVault(dto: CreateVaultDto): Vault {
        const now = new Date();
        const vault: Vault = {
            id: `demo-new-vault-${this.seq++}`,
            name: dto.name,
            description: dto.description,
            visibilityLevel: dto.visibilityLevel ?? VisibilityLevel.INHERIT,
            ownerId: this.owner.employeeId,
            parentId: dto.parentId ?? null,
            owner: { id: this.owner.employeeId, firstName: this.owner.firstName, lastName: this.owner.lastName },
            createdAt: now,
            updatedAt: now
        };
        this.vaults.push(vault);
        this.markWrite('vault');
        return vault;
    }

    updateVault(id: string, dto: UpdateVaultDto): Vault | undefined {
        const vault = this.getVault(id);
        if (!vault) return undefined;
        Object.assign(vault, dto, { updatedAt: new Date() });
        this.markWrite('vault');
        return vault;
    }

    deleteVault(id: string): void {
        this.vaults = this.vaults.filter(v => v.id !== id);
        this.credentials = this.credentials.filter(c => c.vaultId !== id);
    }

    getCredentialList(): { data: CredentialListItem[]; total: number; page: number; limit: number } {
        const data = this.credentials.map(c => ({
            id: c.id,
            title: c.title,
            url: c.url,
            ownerId: c.ownerId,
            owner: c.owner,
            vault: c.vault,
            createdAt: c.createdAt
        }));
        return { data, total: data.length, page: 1, limit: 1000 };
    }

    getCredential(id: string): Credential | undefined {
        return this.credentials.find(c => c.id === id);
    }

    createCredential(dto: CreateCredentialDto): Credential {
        const credential = this.buildCredential(`demo-new-cred-${this.seq++}`, dto);
        this.credentials.push(credential);
        this.markWrite('credential');
        return credential;
    }

    updateCredential(id: string, dto: UpdateCredentialDto): Credential | undefined {
        const credential = this.getCredential(id);
        if (!credential) return undefined;
        Object.assign(credential, dto, { updatedAt: new Date() });
        this.markWrite('credential');
        return credential;
    }

    deleteCredential(id: string): void {
        this.credentials = this.credentials.filter(c => c.id !== id);
    }

    getAccessLogs(credentialId: string): AccessLog[] {
        const hoursAgo = (h: number) => new Date(Date.now() - h * 60 * 60 * 1000);
        return [
            {
                id: 'demo-log-2', credentialId, employeeId: 'demo-colleague',
                employee: { id: 'demo-colleague', firstName: 'Laura', lastName: 'Gómez (ejemplo)' },
                action: 'accessed', accessedAt: hoursAgo(2)
            },
            {
                id: 'demo-log-1', credentialId, employeeId: this.owner.employeeId,
                employee: { id: this.owner.employeeId, firstName: this.owner.firstName, lastName: this.owner.lastName },
                action: 'created', accessedAt: hoursAgo(5)
            }
        ];
    }

    private buildCredential(id: string, dto: Partial<CreateCredentialDto>): Credential {
        const vault = this.getVault(dto.vaultId ?? '');
        const now = new Date();
        return {
            id,
            title: dto.title ?? '',
            url: dto.url,
            username: dto.username,
            password: dto.password,
            directLoginUrl: dto.directLoginUrl,
            notes: dto.notes,
            visibilityLevel: dto.visibilityLevel ?? VisibilityLevel.INHERIT,
            ownerId: this.owner.employeeId,
            owner: { id: this.owner.employeeId, firstName: this.owner.firstName, lastName: this.owner.lastName },
            vaultId: vault?.id ?? '',
            vault: { id: vault?.id ?? '', name: vault?.name ?? '' },
            createdAt: now,
            updatedAt: now
        };
    }

    private seedVaults(): Vault[] {
        const now = new Date();
        const owner = { id: this.owner.employeeId, firstName: this.owner.firstName, lastName: this.owner.lastName };
        return [
            {
                id: 'demo-vault-1', name: 'Cuentas de Trabajo (ejemplo)', description: 'Accesos del equipo',
                visibilityLevel: VisibilityLevel.PRIVATE, ownerId: this.owner.employeeId, parentId: null, owner,
                createdAt: now, updatedAt: now
            },
            {
                id: 'demo-vault-2', name: 'Redes Sociales (ejemplo)',
                visibilityLevel: VisibilityLevel.INHERIT, ownerId: this.owner.employeeId, parentId: 'demo-vault-1', owner,
                createdAt: now, updatedAt: now
            }
        ];
    }

    private seedCredentials(): Credential[] {
        return [
            this.buildCredential('demo-cred-1', {
                title: 'Gmail corporativo (ejemplo)',
                url: 'https://mail.google.com',
                username: 'equipo@ejemplo.com',
                password: 'Ejemplo-1234',
                vaultId: 'demo-vault-1'
            })
        ];
    }

    /** Registra que el usuario "guardó" algo durante la práctica (para saber si un formulario se envió o se canceló). */
    markWrite(key: string): void {
        this.writes.add(key);
    }

    didWrite(key: string): boolean {
        return this.writes.has(key);
    }

    // ---- Perfil

    getEmergencyContacts(): EmergencyContact[] {
        return [...this.contacts];
    }

    addEmergencyContact(dto: { name: string; relationship: string; phone: string; email?: string }): EmergencyContact {
        const contact: EmergencyContact = {
            id: this.nextContactId++,
            employeeId: DEMO_EMPLOYEE_ID,
            name: dto.name,
            relationship: dto.relationship,
            phone: dto.phone,
            email: dto.email || null,
            createdAt: new Date().toISOString()
        };
        this.contacts.push(contact);
        this.markWrite('emergency-contact');
        return contact;
    }

    removeEmergencyContact(id: number): void {
        this.contacts = this.contacts.filter(c => c.id !== id);
    }

    getHealth(): EmployeeHealth {
        return {
            id: 910200,
            employeeId: DEMO_EMPLOYEE_ID,
            bloodType: 'O+',
            allergies: [{ name: 'Penicilina', detail: 'Urticaria' }],
            conditions: [{ name: 'Ninguna' }],
            medications: [{ name: 'Ninguna' }],
            otherInfo: 'Ninguna'
        };
    }

    getContactInfoLogs(): ContactInfoLog[] {
        return [{
            id: 'demo-log-1',
            createdAt: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000).toISOString(),
            changedBy: 'Tú',
            fields: [{ field: 'phone', label: 'Teléfono Personal', from: '3001112233', to: '3004445566' }]
        }];
    }

    private seedContacts(): EmergencyContact[] {
        return [{
            id: 910001,
            employeeId: DEMO_EMPLOYEE_ID,
            name: 'María García (ejemplo)',
            relationship: 'Madre',
            phone: '3001234567',
            email: null
        }];
    }

    getVacationBalance(): VacationBalance {
        const eligible = this.eligibility.vacation;
        return {
            rateApplied: eligible ? 15 : 0,
            totalAccrued: eligible ? 18 : 0,
            totalUsed: eligible ? 3 : 0,
            breakdown: { taken: eligible ? 3 : 0, compensated: 0, settled: 0, adjustments: 0 },
            pendingReserved: 0,
            realBalance: eligible ? 15 : 0,
            availableBalance: eligible ? 15 : 0,
            isEligible: eligible
        };
    }

    getCompensatedBalance(): CompensatedTimeBalance {
        return {
            totalAccumulated: 16,
            totalUsed: 0,
            breakdown: { accumulated: 16, used: 0, expired: 0, adjustments: 0 },
            pendingReserved: 0,
            realBalance: 16,
            availableBalance: 16,
            realBalanceInDays: 2,
            availableBalanceInDays: 2
        };
    }

    getGiftedDaysBalance(): GiftedDaysBalance {
        const eligible = this.eligibility.gifted;
        const days = eligible ? 2 : 0;
        return { totalAccrued: days, totalDays: days, availableDays: days, pendingDays: 0, isEligible: eligible };
    }

    getBenefitAllocations(): BenefitAllocation[] {
        const make = (id: number, benefitType: BenefitType, monthlyQuota: number): BenefitAllocation => ({
            id, employeeId: DEMO_EMPLOYEE_ID, benefitType, monthlyQuota, usedDays: 0, availableDays: monthlyQuota
        });
        return [
            make(900101, BenefitType.REMOTE_SATURDAY, 2),
            make(900102, BenefitType.HOME_OFFICE, 4),
            make(900103, BenefitType.WORKCATION, 1)
        ];
    }

    /** Solicitudes de ejemplo + las creadas durante la práctica (más recientes primero). */
    getRequests(): Request[] {
        return [...this.createdRequests, ...this.seedRequests()];
    }

    createRequest(type: RequestType, details: Record<string, any>): Request {
        const now = new Date().toISOString();
        const enrichedDetails = { ...details };
        if (details['startDate'] && details['endDate']) {
            const days = this.countDaysExcludingSundays(details['startDate'], details['endDate']);
            if (type === RequestType.VACATION) enrichedDetails['calculatedDays'] = days;
            if (type === RequestType.GIFTED_DAY_USAGE) enrichedDetails['days'] = days;
        }
        const request: Request = {
            id: this.nextId++,
            type,
            status: RequestStatus.PENDING,
            details: enrichedDetails,
            employeeId: DEMO_EMPLOYEE_ID,
            createdAt: now,
            updatedAt: now
        };
        this.createdRequests.unshift(request);
        return request;
    }

    private countDaysExcludingSundays(start: string, end: string): number {
        const current = new Date(`${start}T00:00:00`);
        const last = new Date(`${end}T00:00:00`);
        let count = 0;
        while (current <= last) {
            if (current.getDay() !== 0) count++;
            current.setDate(current.getDate() + 1);
        }
        return count;
    }

    private seedRequests(): Request[] {
        const day = 24 * 60 * 60 * 1000;
        const iso = (offsetDays: number, hour = 9) => {
            const d = new Date(Date.now() + offsetDays * day);
            d.setHours(hour, 0, 0, 0);
            return d.toISOString();
        };
        const dateOnly = (offsetDays: number) => iso(offsetDays).split('T')[0];

        // Ejemplos de la ausencia que el empleado sí puede pedir: vacaciones (contrato laboral)
        // o días obsequiados (prestación de servicios). Sin ninguno de los dos, solo se muestra el permiso.
        const leaveType = this.eligibility.vacation ? RequestType.VACATION : RequestType.GIFTED_DAY_USAGE;
        const leaveDetails = (start: number, end: number, days: number): Record<string, any> =>
            leaveType === RequestType.VACATION
                ? { startDate: dateOnly(start), endDate: dateOnly(end), calculatedDays: days }
                : { startDate: dateOnly(start), endDate: dateOnly(end), days, reason: 'Descanso personal (ejemplo)' };
        const hasLeave = this.eligibility.vacation || this.eligibility.gifted;

        const leaves: Request[] = hasLeave ? [
            {
                id: 900002,
                type: leaveType,
                status: RequestStatus.APPROVED,
                details: leaveDetails(20, 24, 5),
                employeeId: DEMO_EMPLOYEE_ID,
                createdAt: iso(-6),
                updatedAt: iso(-5)
            },
            {
                id: 900001,
                type: leaveType,
                status: RequestStatus.REJECTED,
                details: leaveDetails(5, 7, 3),
                reviewerComment: 'Coincide con el cierre del proyecto. Propón nuevas fechas (ejemplo).',
                employeeId: DEMO_EMPLOYEE_ID,
                createdAt: iso(-12),
                updatedAt: iso(-11)
            }
        ] : [];

        return [
            {
                id: 900003,
                type: RequestType.ORDINARY_PERMISSION,
                status: RequestStatus.PENDING,
                details: {
                    exitDateTime: iso(2, 15),
                    returnDateTime: iso(2, 17),
                    durationHours: 2,
                    reason: 'Trámite personal (ejemplo)'
                },
                employeeId: DEMO_EMPLOYEE_ID,
                createdAt: iso(-1),
                updatedAt: iso(-1)
            },
            ...leaves
        ];
    }
}
