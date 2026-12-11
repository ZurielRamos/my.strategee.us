import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonCard, IonCardContent } from '@ionic/angular/standalone';
import { Client } from '../../models/client.model';

@Component({
    selector: 'app-client-card',
    templateUrl: './client-card.component.html',
    styleUrls: ['./client-card.component.scss'],
    standalone: true,
    imports: [CommonModule, IonCard, IonCardContent]
})
export class ClientCardComponent {
    @Input() client!: Client;
    @Output() cardClick = new EventEmitter<Client>();

    get initial(): string {
        return (this.client.name.trim().charAt(0) || '?').toUpperCase();
    }

    onCardClick() {
        this.cardClick.emit(this.client);
    }
}
