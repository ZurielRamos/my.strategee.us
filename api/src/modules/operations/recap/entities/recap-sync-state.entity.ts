import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/** Cursores de la sincronización con recapmeeting, uno por entidad (por ejemplo, el último "modified" leído). */
@Entity('recap_sync_state')
export class RecapSyncState {
    @PrimaryColumn({ type: 'varchar', length: 100 })
    key: string;

    @Column({ type: 'varchar', length: 255, nullable: true })
    value: string | null;

    @UpdateDateColumn()
    updatedAt: Date;
}
