import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
    IonCard, IonCardHeader, IonCardTitle, IonCardContent, IonList, IonItem, IonLabel,
    IonInput, IonToggle, IonButton, IonIcon, IonSelect, IonSelectOption
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { logoWhatsapp, trashOutline } from 'ionicons/icons';
import { ToastService } from '../../../../shared/services/toast.service';
import {
    SmarterService, SmarterInbox, SmarterTemplate, NotificationTemplateMapping
} from '../../services/smarter.service';

interface MappingRow {
    type: string;
    label: string;
    templateKey: string; // "nombre|idioma"
    variables: string[];
    buttons: string[];
    enabled: boolean;
    configured: boolean;
    saving: boolean;
}

const BUTTON_SOURCE_LABELS: Record<string, string> = {
    route: 'Página de la notificación (ej. Mis solicitudes)',
    requestId: 'ID de la solicitud',
    notificationId: 'ID de la notificación'
};

const VARIABLE_LABELS: Record<string, string> = {
    employeeFirstName: 'Nombre del empleado',
    employeeFullName: 'Nombre completo del empleado',
    title: 'Título de la notificación',
    message: 'Mensaje de la notificación',
    requestType: 'Tipo de solicitud (ej. vacaciones)',
    reviewerComment: 'Comentario de quien revisó la solicitud',
    requesterName: 'Nombre de quien hizo la solicitud (avisos a encargados)'
};

@Component({
    selector: 'app-whatsapp-notifications-settings',
    standalone: true,
    templateUrl: './whatsapp-notifications-settings.component.html',
    styleUrls: ['./whatsapp-notifications-settings.component.scss'],
    imports: [
        CommonModule, FormsModule, IonCard, IonCardHeader, IonCardTitle, IonCardContent, IonList,
        IonItem, IonLabel, IonInput, IonToggle, IonButton, IonIcon, IonSelect, IonSelectOption
    ]
})
export class WhatsappNotificationsSettingsComponent implements OnInit {
    private smarter = inject(SmarterService);
    private toast = inject(ToastService);

    apiUrl = '';
    slug = '';
    apiToken = '';
    hasToken = false;
    inboxId: string | null = null;
    defaultCountryCode = '57';
    enabled = false;
    configLoading = false;
    configured = false;

    inboxes: SmarterInbox[] = [];
    templates: SmarterTemplate[] = [];
    variableSources: string[] = [];
    buttonSources: string[] = [];
    rows: MappingRow[] = [];

    constructor() {
        addIcons({ logoWhatsapp, trashOutline });
    }

    ngOnInit() {
        this.smarter.getConfig().subscribe({
            next: config => {
                if (config) {
                    this.applyConfig(config);
                    this.loadInboxesAndTemplates();
                }
                this.loadMappings();
            },
            error: () => this.toast.error('Error al cargar la configuración de Smarter')
        });
    }

    variableLabel(source: string): string {
        return VARIABLE_LABELS[source] ?? source;
    }

    templateKey(t: { name: string; language: string }): string {
        return `${t.name}|${t.language}`;
    }

    /** Textos con {{n}} del cuerpo de la plantilla seleccionada, para mostrar cuántas variables pide. */
    variableCount(row: MappingRow): number {
        const template = this.templates.find(t => this.templateKey(t) === row.templateKey);
        const body = template?.components.find(c => c.type === 'BODY')?.text ?? '';
        const matches = body.match(/\{\{\d+\}\}/g) ?? [];
        return new Set(matches).size;
    }

    buttonSourceLabel(source: string): string {
        return BUTTON_SOURCE_LABELS[source] ?? source;
    }

    /** Botones de la plantilla seleccionada, para mostrar cuáles lleva y cuáles piden valor. */
    templateButtons(row: MappingRow): Array<{ text: string; type: string; dynamic: boolean; url?: string }> {
        const template = this.templates.find(t => this.templateKey(t) === row.templateKey);
        const buttons = template?.components.find(c => c.type === 'BUTTONS')?.buttons ?? [];
        return buttons.map(b => ({
            text: b.text ?? '',
            type: b.type,
            dynamic: b.type === 'URL' && /\{\{\d+\}\}/.test(b.url ?? ''),
            url: b.url
        }));
    }

    /** Posición, entre los botones con variable, del botón que está en `index` de la plantilla. */
    dynamicIndex(row: MappingRow, index: number): number {
        return this.templateButtons(row).slice(0, index).filter(b => b.dynamic).length;
    }

    dynamicButtonCount(row: MappingRow): number {
        return this.templateButtons(row).filter(b => b.dynamic).length;
    }

    onTemplateChange(row: MappingRow) {
        const count = this.variableCount(row);
        row.variables = Array.from({ length: count }, (_, i) => row.variables[i] ?? this.variableSources[0] ?? 'message');
        const buttonCount = this.dynamicButtonCount(row);
        row.buttons = Array.from({ length: buttonCount }, (_, i) => row.buttons[i] ?? this.buttonSources[0] ?? 'route');
    }

    saveConfig() {
        this.configLoading = true;
        this.smarter.updateConfig({
            apiUrl: this.apiUrl.trim(),
            slug: this.slug.trim(),
            apiToken: this.apiToken.trim() || undefined,
            inboxId: this.inboxId,
            defaultCountryCode: this.defaultCountryCode.trim(),
            enabled: this.enabled
        }).subscribe({
            next: config => {
                this.applyConfig(config);
                this.configLoading = false;
                this.toast.success('Configuración de Smarter guardada');
                this.loadInboxesAndTemplates();
            },
            error: err => {
                this.configLoading = false;
                this.toast.error(this.errorText(err, 'Error al guardar la configuración'));
            }
        });
    }

    onInboxChange() {
        this.templates = [];
        if (this.inboxId) {
            this.smarter.getTemplates(this.inboxId).subscribe({
                next: templates => this.templates = templates,
                error: err => this.toast.error(this.errorText(err, 'Error al cargar las plantillas'))
            });
        }
    }

    saveRow(row: MappingRow) {
        const template = this.templates.find(t => this.templateKey(t) === row.templateKey);
        if (!template) {
            this.toast.warning('Selecciona una plantilla');
            return;
        }
        if (row.variables.length !== this.variableCount(row) || row.buttons.length !== this.dynamicButtonCount(row)) {
            this.onTemplateChange(row);
        }
        row.saving = true;
        this.smarter.saveNotificationTemplate(row.type, {
            templateName: template.name,
            languageCode: template.language,
            variables: row.variables,
            buttons: row.buttons,
            enabled: row.enabled
        }).subscribe({
            next: () => {
                row.saving = false;
                row.configured = true;
                this.toast.success('Plantilla guardada');
            },
            error: err => {
                row.saving = false;
                this.toast.error(this.errorText(err, 'Error al guardar la plantilla'));
            }
        });
    }

    clearRow(row: MappingRow) {
        this.smarter.removeNotificationTemplate(row.type).subscribe({
            next: () => {
                row.templateKey = '';
                row.variables = [];
                row.buttons = [];
                row.configured = false;
                this.toast.success('Plantilla quitada');
            },
            error: err => this.toast.error(this.errorText(err, 'Error al quitar la plantilla'))
        });
    }

    private applyConfig(config: { apiUrl: string; slug: string; hasToken: boolean; inboxId: string | null; defaultCountryCode: string; enabled: boolean }) {
        this.apiUrl = config.apiUrl;
        this.slug = config.slug;
        this.hasToken = config.hasToken;
        this.apiToken = '';
        this.inboxId = config.inboxId;
        this.defaultCountryCode = config.defaultCountryCode;
        this.enabled = config.enabled;
        this.configured = true;
    }

    private loadInboxesAndTemplates() {
        this.smarter.getInboxes().subscribe({
            next: inboxes => this.inboxes = inboxes,
            error: err => this.toast.error(this.errorText(err, 'Error al cargar las bandejas'))
        });
        if (this.inboxId) this.onInboxChange();
    }

    private loadMappings() {
        this.smarter.getNotificationTemplates().subscribe({
            next: res => {
                this.variableSources = res.variableSources;
                this.buttonSources = res.buttonSources;
                this.rows = res.notificationKeys.map(({ key: type, label }) => {
                    const m: NotificationTemplateMapping | undefined = res.mappings.find(x => x.notificationType === type);
                    return {
                        type,
                        label,
                        templateKey: m ? `${m.templateName}|${m.languageCode}` : '',
                        variables: m?.variables ?? [],
                        buttons: m?.buttons ?? [],
                        enabled: m?.enabled ?? true,
                        configured: !!m,
                        saving: false
                    };
                });
            },
            error: () => this.toast.error('Error al cargar las plantillas por notificación')
        });
    }

    private errorText(err: any, fallback: string): string {
        const message = err?.error?.message;
        return Array.isArray(message) ? message.join(', ') : message || fallback;
    }
}
