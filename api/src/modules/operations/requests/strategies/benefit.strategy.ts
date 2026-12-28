import { Injectable, BadRequestException, InternalServerErrorException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between } from 'typeorm';
import { BenefitsService } from '@modules/core/benefits/benefits.service';
import { Request } from '@modules/operations/requests/entities/request.entity';
import { BenefitRequestDetailsDto } from '@modules/operations/requests/dto/details/benefit-details.dto';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { BenefitType } from '@modules/core/benefits/enums/benefit-type.enum';
import { firstValueFrom } from 'rxjs';
import { HttpService } from '@nestjs/axios';
import { EmployeesService } from '@modules/core/employees/employees.service';
import { IRequestStrategy } from './request-strategy.interface';
import { RequestType } from '@modules/operations/requests/enums/request-type.enum';
import { RequestStatus } from '@modules/operations/requests/enums/request-status.enum';
import { cycleStart, idoTargetCycleDate, previousCycleDate } from '../ido-cycles';

/** Respuesta de la API de IDO cuando la fecha no cae en un período creado (p. ej. un mes que aún no empieza). */
const NO_ACTIVE_PERIOD = /per[ií]odo activo/i;
/** Máximo de ciclos hacia atrás que se prueban cuando el período no existe. */
const MAX_CYCLE_FALLBACKS = 6;

type IdoLookup = { ido: number; quincena?: string } | 'NO_PERIOD';

@Injectable()
export class BenefitStrategy implements IRequestStrategy {
    constructor(
        private readonly benefitsService: BenefitsService,
        // Inyectamos el repo de Request para consultar el consumo del mes
        @InjectRepository(Request)
        private readonly requestRepository: Repository<Request>,
        private readonly httpService: HttpService,
        private readonly employeesService: EmployeesService
    ) { }

    async validate(details: any, employeeId: string): Promise<void> {
        // 1. Validar DTO
        const dto = plainToInstance(BenefitRequestDetailsDto, details);
        const errors = await validate(dto);
        if (errors.length > 0) throw new BadRequestException('Datos inválidos');

        // ---------------------------------------------------------
        // 1. CORRECCIÓN #1: VALIDAR FECHAS PASADAS
        // ---------------------------------------------------------
        const requestDate = new Date(dto.date);

        // Creamos fecha de "hoy" sin horas para comparar solo días
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        // Ajustamos requestDate sin horas para la comparación
        const targetDate = new Date(requestDate);
        targetDate.setHours(0, 0, 0, 0);

        if (targetDate < today) {
            throw new BadRequestException('No se permiten solicitudes de beneficios para fechas pasadas.');
        }


        // ---------------------------------------------------------
        // 2. CORRECCIÓN #2: VALIDACIÓN EXTERNA DE IDO
        // ---------------------------------------------------------
        const idoRestrictedTypes = [
            BenefitType.REMOTE_SATURDAY,    // Sábado Remoto
            BenefitType.IDO_REST_SATURDAY   // Sábado Descanso IDO
        ];

        if (idoRestrictedTypes.includes(dto.benefitType)) {
            await this.validateIdoRequirement(employeeId, dto.date);
        }

        // 2. Determinar el mes objetivo basado en la FECHA DEL BENEFICIO (No de creación)
        const targetMonth = targetDate.getMonth();
        const targetYear = targetDate.getFullYear();

        // 3. Obtener Cupo
        const quota = await this.benefitsService.getMonthlyQuota(employeeId, dto.benefitType);
        if (quota === 0) throw new BadRequestException(`No tienes asignado el beneficio: ${dto.benefitType}`);

        // 4. Buscar solicitudes existentes
        // Traemos todas las solicitudes de BENEFIT de este empleado que NO estén rechazadas/canceladas.
        // Nota: Es mejor filtrar las fechas en memoria porque filtrar JSON en SQL varía entre motores.
        const allBenefitRequests = await this.requestRepository.find({
            where: {
                employeeId,
                type: RequestType.BENEFIT,
                // No filtramos por createdAt aquí, lo haremos abajo por la fecha real dentro del JSON
            }
        });

        let consumed = 0;

        for (const req of allBenefitRequests) {
            // A. Ignorar solicitudes muertas
            if (req.status === RequestStatus.REJECTED || req.status === RequestStatus.CANCELLED) continue;

            // B. Ignorar otros tipos de beneficios (ej: si pido Home Office, ignoro los Sábados Remotos)
            if (req.details['benefitType'] !== dto.benefitType) continue;

            // C. CRÍTICO: Verificar si la solicitud pertenece al MISMO MES objetivo
            const reqDate = new Date(req.details['date']);
            if (reqDate.getMonth() === targetMonth && reqDate.getFullYear() === targetYear) {
                // Aquí sumamos APPROVED y PENDING
                consumed += Number(req.details['amount']);
            }
        }

        // 5. Validación Final
        // Consumido (Incluye Pendientes) + Nuevo > Cupo
        if ((consumed + dto.amount) > quota) {
            throw new BadRequestException(
                `Cupo excedido para ${dto.benefitType} en ${(targetMonth + 1)}/${targetYear}. ` +
                `Cupo: ${quota}, Usado+Pendiente: ${consumed}, Solicitado: ${dto.amount}`
            );
        }
    }

    /**
     * Valida el IDO para un sábado solicitado.
     * 1. Se consulta la API con la fecha del sábado y `sabado: true`. La API usa el ciclo anterior al que
     *    contiene (fecha − 5 días), así que un sábado a menos de 5 días del inicio de su quincena se evalúa
     *    con un ciclo más atrás.
     * 2. Si la API responde que no hay período activo (el sábado cae en un mes o quincena que aún no existe),
     *    se consulta ese mismo ciclo objetivo directamente (`sabado: false`) y, si tampoco existe, se retrocede
     *    de a un ciclo hasta encontrar uno, sin pasar del ciclo actual.
     */
    private async validateIdoRequirement(employeeId: string, dateString: string): Promise<void> {
        const employee = await this.employeesService.findOne(employeeId);
        if (!employee.corporateEmail) {
            throw new BadRequestException('El empleado no tiene correo corporativo configurado para validar el IDO.');
        }
        const date = dateString.substring(0, 10);
        console.log(`[IDO Validation] Empleado ${employeeId} (${employee.corporateEmail}), sábado ${date}, límite ${employee.idoLimit}`);

        let lookup = await this.fetchIdo(employee.corporateEmail, date, true);

        if (lookup === 'NO_PERIOD') {
            const todayCycle = cycleStart(new Date().toISOString().substring(0, 10));
            let queryDate = idoTargetCycleDate(date);
            // El ciclo objetivo puede estar en el futuro si el sábado está lejos: se empieza desde el actual
            if (cycleStart(queryDate) > todayCycle) queryDate = new Date().toISOString().substring(0, 10);
            console.log(`[IDO Validation] Sin período activo para ${date}, se consulta el ciclo de ${queryDate}`);
            lookup = await this.fetchIdo(employee.corporateEmail, queryDate, false);
            for (let i = 0; lookup === 'NO_PERIOD' && i < MAX_CYCLE_FALLBACKS; i++) {
                queryDate = previousCycleDate(queryDate);
                console.log(`[IDO Validation] Sin período activo, se consulta el ciclo anterior: ${queryDate}`);
                lookup = await this.fetchIdo(employee.corporateEmail, queryDate, false);
            }
        }

        if (lookup === 'NO_PERIOD') {
            throw new BadRequestException('No hay un período de IDO activo para validar tu indicador. Intenta más tarde o contacta a Recursos Humanos.');
        }

        const idoLimit = Number(employee.idoLimit);
        console.log(`[IDO Validation] IDO ${lookup.ido} (${lookup.quincena ?? '-'}) vs límite ${idoLimit}`);
        if (lookup.ido <= idoLimit) {
            throw new BadRequestException(
                `Tu indicador IDO (${lookup.ido}%) no supera el límite requerido (${idoLimit}%) para solicitar este beneficio.`
            );
        }
    }

    /**
     * Consulta el IDO en la API externa. Con `sabado: true` la API devuelve el ciclo anterior al de
     * (fecha − 5 días); con `sabado: false`, el ciclo que contiene la fecha.
     */
    private async fetchIdo(email: string, fecha: string, sabado: boolean): Promise<IdoLookup> {
        const apiUrl = 'https://tickets.strategee.us/tickets/getIDO';
        let data: any;
        try {
            ({ data } = await firstValueFrom(
                this.httpService.post(apiUrl, { email, fecha_solicitud: fecha, sabado })
            ));
        } catch (error) {
            console.error('[IDO API Error]', error?.message);
            throw new InternalServerErrorException('Error de conexión al validar el indicador IDO. Intente más tarde.');
        }
        // Estructura esperada: { result: true, Response: { quincena: "DICIEMBRE 2 - 2026", ido: "85.82" } }
        if (data?.result && data.Response?.ido != null) {
            const ido = parseFloat(data.Response.ido);
            if (!isNaN(ido)) return { ido, quincena: data.Response.quincena };
        }
        if (NO_ACTIVE_PERIOD.test(String(data?.Response?.message ?? ''))) return 'NO_PERIOD';
        console.warn('[IDO API Warning] Respuesta inesperada:', JSON.stringify(data));
        throw new BadRequestException('No se pudo verificar tu indicador IDO en el sistema externo.');
    }

    async processBeforeSave(details: any): Promise<any> {
        return details; // Se guarda tal cual
    }

    async onApprove(request: Request): Promise<void> {
        // No necesitamos descontar de un Ledger porque el cálculo es dinámico por mes.
        // Podríamos enviar una notificación aquí.
        console.log(`Beneficio ${request.details['benefitType']} aprobado para ${request.employeeId}`);
    }

    async onReject(request: Request): Promise<void> {
        // Al rechazar, el estado cambia a REJECTED, por lo que la función 'validate'
        // dejará de sumar esta cantidad automáticamente la próxima vez.
    }

    getRequestType(): string {
        return RequestType.BENEFIT;
    }
}