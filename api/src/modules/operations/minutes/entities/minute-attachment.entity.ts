import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Minute } from './minute.entity';

/** Imagen o documento adjunto a un acta (espejo de `contacs_files` y `contacs_documents`). */
@Entity('minute_attachments')
@Index(['type', 'recapId'], { unique: true })
export class MinuteAttachment {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    /** Id en contacs_files (imágenes) o contacs_documents (documentos). */
    @Column({ type: 'bigint' })
    recapId: string;

    @Column({ type: 'varchar', length: 10 })
    type: 'image' | 'document';

    @Index()
    @Column({ type: 'char', length: 36 })
    minuteId: string;

    @ManyToOne(() => Minute, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'minute_id' })
    minute: Minute;

    @Column({ type: 'varchar', length: 255 })
    fileName: string;

    @Column({ type: 'varchar', length: 500 })
    url: string;

    @Column({ type: 'varchar', length: 19, nullable: true })
    recapCreatedAt: string | null;
}
