import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('smarter_config')
export class SmarterConfig {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ type: 'varchar', comment: 'URL base de la API de Smarter, ej: https://smarter.example.com/api' })
    apiUrl: string;

    @Column({ type: 'varchar', comment: 'Slug de la cuenta (tenant) en Smarter' })
    slug: string;

    @Column({ type: 'varchar', comment: 'API token de un administrador de la cuenta en Smarter' })
    apiToken: string;

    @Column({ type: 'varchar', nullable: true, comment: 'ID de la bandeja de WhatsApp desde la que se envía' })
    inboxId: string | null;

    @Column({ type: 'varchar', length: 5, default: '57', comment: 'Indicativo que se antepone a teléfonos de 10 dígitos' })
    defaultCountryCode: string;

    @Column({ type: 'boolean', default: false })
    enabled: boolean;

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
