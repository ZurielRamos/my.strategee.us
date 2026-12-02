import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { IonContent } from '@ionic/angular/standalone';
import { environment } from 'src/environments/environment';
import {
    DEFAULT_LEGAL_CONFIG,
    LEGAL_UPDATED,
    LEGAL_VERSION,
    LegalConfig,
    LegalDocument,
    buildLegalDocuments,
    isLegalConfigPending,
} from '../../legal/legal-content';

@Component({
    selector: 'app-legal',
    templateUrl: './legal.page.html',
    styleUrls: ['./legal.page.scss'],
    standalone: true,
    imports: [CommonModule, RouterLink, IonContent],
})
export class LegalPage implements OnInit {
    document: LegalDocument | null = null;
    notFound = false;
    readonly version = LEGAL_VERSION;
    readonly updated = LEGAL_UPDATED;
    otherDocuments: LegalDocument[] = [];

    constructor(private route: ActivatedRoute, private http: HttpClient) { }

    ngOnInit() {
        const slug = this.route.snapshot.paramMap.get('doc') || '';
        // Los datos del Responsable vienen del .env del API (LEGAL_*)
        this.http.get<LegalConfig>(`${environment.apiUrl}/public/legal-config`).subscribe({
            next: (config) => this.show(slug, config),
            error: () => this.show(slug, DEFAULT_LEGAL_CONFIG),
        });
    }

    private show(slug: string, config: LegalConfig) {
        if (isLegalConfigPending(config)) {
            console.warn('Faltan datos legales por configurar en el .env del API (LEGAL_*).');
        }
        const documents = buildLegalDocuments(config);
        this.otherDocuments = Object.values(documents);
        this.document = documents[slug] ?? null;
        this.notFound = !this.document;
    }
}
