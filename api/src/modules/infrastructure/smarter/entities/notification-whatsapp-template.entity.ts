import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

/** Plantilla de WhatsApp (Smarter) que se usa para cada tipo de notificación. */
@Entity('notification_whatsapp_templates')
export class NotificationWhatsappTemplate {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ type: 'varchar', length: 60, unique: true })
    notificationType: string;

    @Column({ type: 'varchar', length: 200 })
    templateName: string;

    @Column({ type: 'varchar', length: 20, default: 'es' })
    languageCode: string;

    /** Origen de cada variable de la plantilla, en orden: {{1}}, {{2}}, ... */
    @Column({ type: 'json', default: () => "'[]'" })
    variables: string[];

    /** Valor de cada botón URL con variable de la plantilla, en orden. */
    @Column({ type: 'json', default: () => "'[]'" })
    buttons: string[];

    @Column({ type: 'boolean', default: true })
    enabled: boolean;

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
