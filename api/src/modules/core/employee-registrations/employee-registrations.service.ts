import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import * as crypto from 'crypto';
import { RegistrationLink } from './entities/registration-link.entity';
import { SubmitRegistrationDto } from './dto/submit-registration.dto';
import { Employee } from '@modules/core/employees/entities/employee.entity';
import { EmergencyContact } from '@modules/core/employees/entities/emergency-contact.entity';
import { EmployeeHealth } from '@modules/core/health/entities/employee-health.entity';
import { EmployeeParafiscales } from '@modules/core/parafiscales/entities/employee-parafiscales.entity';
import { EmployeeStatus } from '@modules/core/employees/enums/employee-status.enum';

@Injectable()
export class EmployeeRegistrationsService {
    constructor(
        @InjectRepository(RegistrationLink)
        private readonly linksRepository: Repository<RegistrationLink>,
        @InjectRepository(Employee)
        private readonly employeesRepository: Repository<Employee>,
        private readonly dataSource: DataSource,
    ) { }

    // ---------------------------------------------------------------- admin

    async getActiveLink(): Promise<RegistrationLink | null> {
        return this.linksRepository.findOne({ where: { isActive: true }, order: { createdAt: 'DESC' } });
    }

    /** Genera un enlace nuevo e invalida los anteriores. */
    async generateLink(): Promise<RegistrationLink> {
        await this.linksRepository.update({ isActive: true }, { isActive: false });
        const link = this.linksRepository.create({
            token: crypto.randomBytes(24).toString('hex'),
            isActive: true,
        });
        return this.linksRepository.save(link);
    }

    async disableLink(): Promise<void> {
        await this.linksRepository.update({ isActive: true }, { isActive: false });
    }

    // --------------------------------------------------------------- público

    private async assertValidToken(token: string): Promise<void> {
        const link = await this.linksRepository.findOne({ where: { token, isActive: true } });
        if (!link) {
            throw new NotFoundException('El enlace de registro no es válido o ya no está disponible');
        }
    }

    /** Valida el enlace; el formulario público ya no requiere catálogos. */
    async getOptions(token: string): Promise<{ valid: true }> {
        await this.assertValidToken(token);
        return { valid: true };
    }

    async submit(token: string, dto: SubmitRegistrationDto, ip: string | null = null): Promise<{ success: true }> {
        await this.assertValidToken(token);

        // Campo trampa: si viene lleno es un bot; se responde igual que un éxito.
        if (dto.website) {
            return { success: true };
        }

        const personalEmail = dto.personalEmail.trim().toLowerCase();
        const corporateEmail = dto.corporateEmail.trim().toLowerCase();
        const duplicated = await this.employeesRepository.findOne({
            where: [
                { documentNumber: dto.documentNumber.trim() },
                { personalEmail },
                { personalEmail: corporateEmail },
                { corporateEmail },
                { corporateEmail: personalEmail },
            ],
        });
        if (duplicated) {
            // Mensaje genérico para no revelar si un documento o correo ya existe
            throw new ConflictException(
                'Ya existe un registro con estos datos. Si crees que es un error, comunícate con Recursos Humanos.',
            );
        }

        const queryRunner = this.dataSource.createQueryRunner();
        await queryRunner.connect();
        await queryRunner.startTransaction();
        try {
            const employee = queryRunner.manager.create(Employee, {
                firstName: dto.firstName.trim(),
                lastName: dto.lastName.trim(),
                documentType: dto.documentType,
                documentNumber: dto.documentNumber.trim(),
                birthDate: dto.birthDate as any,
                gender: dto.gender,
                address: dto.address.trim(),
                municipality: dto.municipality.trim(),
                neighborhood: dto.neighborhood.trim(),
                personalPhone: dto.personalPhone.trim(),
                personalEmail,
                corporateEmail,
                isActive: false,
                status: EmployeeStatus.PENDING,
                termsAcceptedAt: new Date(),
                termsVersion: dto.termsVersion,
                termsAcceptedIp: ip ? ip.slice(0, 45) : null,
            });
            const saved = await queryRunner.manager.save(employee);

            await queryRunner.manager.save(
                dto.emergencyContacts.map((c) =>
                    queryRunner.manager.create(EmergencyContact, {
                        employeeId: saved.id,
                        name: c.name.trim(),
                        relationship: c.relationship.trim(),
                        phone: c.phone.trim(),
                        email: c.email?.trim() || null,
                    }),
                ),
            );

            const clean = (items: { name: string; detail?: string }[]) =>
                items.map((i) => ({ name: i.name.trim(), detail: i.detail?.trim() || null }));
            await queryRunner.manager.save(
                queryRunner.manager.create(EmployeeHealth, {
                    employeeId: saved.id,
                    bloodType: dto.health.bloodType,
                    allergies: clean(dto.health.allergies),
                    conditions: clean(dto.health.conditions),
                    medications: clean(dto.health.medications),
                    otherInfo: dto.health.otherInfo.trim(),
                }),
            );
            await queryRunner.manager.save(
                queryRunner.manager.create(EmployeeParafiscales, {
                    employeeId: saved.id,
                    eps: dto.parafiscales.eps?.trim() || null,
                    arl: dto.parafiscales.arl?.trim() || null,
                    fondoPension: dto.parafiscales.fondoPension?.trim() || null,
                    cajaCompensacion: dto.parafiscales.cajaCompensacion?.trim() || null,
                }),
            );

            await queryRunner.commitTransaction();
            return { success: true };
        } catch (error) {
            await queryRunner.rollbackTransaction();
            throw error;
        } finally {
            await queryRunner.release();
        }
    }
}
