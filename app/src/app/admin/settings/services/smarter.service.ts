import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface SmarterConfig {
    id: string;
    apiUrl: string;
    slug: string;
    inboxId: string | null;
    defaultCountryCode: string;
    enabled: boolean;
    hasToken: boolean;
}

export interface UpdateSmarterConfigDto {
    apiUrl?: string;
    slug?: string;
    /** Si se omite se conserva el token actual. */
    apiToken?: string;
    inboxId?: string | null;
    defaultCountryCode?: string;
    enabled?: boolean;
}

export interface SmarterInbox { id: string; name: string; status: string; }

export interface SmarterTemplate {
    id: string;
    name: string;
    language: string;
    category: string | null;
    components: Array<{ type: string; text?: string; buttons?: Array<{ type: string; text?: string; url?: string }> }>;
}

export interface NotificationTemplateMapping {
    notificationType: string;
    templateName: string;
    languageCode: string;
    variables: string[];
    buttons: string[];
    enabled: boolean;
}

export interface NotificationTemplatesResponse {
    notificationKeys: Array<{ key: string; label: string }>;
    variableSources: string[];
    buttonSources: string[];
    mappings: NotificationTemplateMapping[];
}

@Injectable({ providedIn: 'root' })
export class SmarterService {
    private apiUrl = `${environment.apiUrl}/smarter`;

    constructor(private http: HttpClient) {}

    getConfig(): Observable<SmarterConfig | null> {
        return this.http.get<SmarterConfig | null>(`${this.apiUrl}/config`);
    }

    updateConfig(dto: UpdateSmarterConfigDto): Observable<SmarterConfig> {
        return this.http.patch<SmarterConfig>(`${this.apiUrl}/config`, dto);
    }

    getInboxes(): Observable<SmarterInbox[]> {
        return this.http.get<SmarterInbox[]>(`${this.apiUrl}/inboxes`);
    }

    getTemplates(inboxId?: string): Observable<SmarterTemplate[]> {
        return this.http.get<SmarterTemplate[]>(`${this.apiUrl}/templates`, { params: inboxId ? { inboxId } : {} });
    }

    getNotificationTemplates(): Observable<NotificationTemplatesResponse> {
        return this.http.get<NotificationTemplatesResponse>(`${this.apiUrl}/notification-templates`);
    }

    saveNotificationTemplate(type: string, dto: Omit<NotificationTemplateMapping, 'notificationType'>): Observable<NotificationTemplateMapping> {
        return this.http.put<NotificationTemplateMapping>(`${this.apiUrl}/notification-templates/${type}`, dto);
    }

    removeNotificationTemplate(type: string): Observable<void> {
        return this.http.delete<void>(`${this.apiUrl}/notification-templates/${type}`);
    }
}
