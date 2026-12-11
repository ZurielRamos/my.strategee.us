import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ClientsSyncService } from './clients-sync.service';

/**
 * - Al arrancar, si nunca se ha sincronizado: importación inicial de todos los clientes.
 * - Cada hora: solo lo modificado en recapmeeting (más la lista de miembros). Los cambios hechos
 *   desde My Strategee no dependen de esto: se guardan localmente al instante.
 * - Cada día a las 3:15: reimportación completa (corrige cambios que no actualizan "modified").
 */
@Injectable()
export class ClientsSyncScheduler implements OnApplicationBootstrap {
    private readonly logger = new Logger(ClientsSyncScheduler.name);

    constructor(private readonly sync: ClientsSyncService) { }

    onApplicationBootstrap(): void {
        // En segundo plano para no retrasar el arranque de la API.
        void this.sync.isInitialized()
            .then((done) => (done ? null : this.run(true)))
            .catch((error) => this.logger.warn(`No se pudo iniciar la importación de clientes: ${error}`));
    }

    @Cron('0 * * * *', { name: 'clients-sync' })
    async syncHourly(): Promise<void> {
        await this.run(false);
    }

    @Cron('15 3 * * *', { name: 'clients-full-sync' })
    async syncDaily(): Promise<void> {
        await this.run(true);
    }

    private async run(full: boolean): Promise<void> {
        try {
            await this.sync.sync(full);
        } catch (error) {
            this.logger.warn(`Falló la sincronización de clientes con recapmeeting: ${error}`);
        }
    }
}
