import { Component, Input, OnInit, OnDestroy, inject, ViewChild, ElementRef, Output, EventEmitter, HostBinding } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, ActivatedRoute } from '@angular/router';
import {
    IonButtons, IonMenuButton, IonIcon, PopoverController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { searchOutline, notificationsOutline, closeOutline, arrowBackOutline } from 'ionicons/icons';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { NotificationsPopoverComponent } from '../notifications-popover/notifications-popover.component';
import { NotificationBadgeComponent } from '../notification-badge/notification-badge.component';

@Component({
    selector: 'app-page-header',
    templateUrl: './page-header.component.html',
    styleUrls: ['./page-header.component.scss'],
    standalone: true,
    providers: [PopoverController],
    imports: [
        CommonModule, FormsModule,
        IonButtons, IonMenuButton, IonIcon,
        NotificationBadgeComponent
    ]
})
export class PageHeaderComponent implements OnInit, OnDestroy {
    @Input() pageTitle: string = '';
    @Input() showSearch: boolean = false;
    @Input() backUrl?: string;
    @Input() useCustomSearch: boolean = false;
    @Input() notificationCount: number = 0;
    @Output() searchChange = new EventEmitter<string>();

    /** Clases del host para que las páginas reserven espacio a los controles flotantes */
    @HostBinding('class.with-search') get withSearch() { return this.showSearch; }
    @HostBinding('class.with-back') get withBack() { return !!this.backUrl; }

    searchQuery: string = '';
    isMobileSearchActive: boolean = false;

    private router = inject(Router);
    private route = inject(ActivatedRoute);
    private popoverCtrl = inject(PopoverController);
    private queryParamsSub?: Subscription;

    @ViewChild('mobileSearchInput') mobileSearchInput?: ElementRef<HTMLInputElement>;

    constructor() {
        addIcons({ searchOutline, notificationsOutline, closeOutline, arrowBackOutline });
    }

    onBack() {
        if (this.backUrl) {
            this.router.navigate([this.backUrl]);
        }
    }

    async openNotifications(event: Event) {
            const popover = await this.popoverCtrl.create({
                component: NotificationsPopoverComponent,
                event: event,
                alignment: 'end',
                size: 'auto',
                dismissOnSelect: false,
                cssClass: 'notifications-popover'
            });

            await popover.present();
        }

    ngOnInit() {
        if (!this.useCustomSearch) {
            this.queryParamsSub = this.route.queryParams.subscribe(params => {
                this.searchQuery = params['search'] || '';
            });
        }
    }

    ngOnDestroy() {
        this.queryParamsSub?.unsubscribe();
    }

    onSearchSubmit(event: any) {
        const value = event.target.value;
        if (this.useCustomSearch) {
            this.searchQuery = value;
            this.searchChange.emit(value);
        } else {
            this.updateSearchQuery(value);
        }
    }

    clearSearch() {
        this.searchQuery = '';
        if (this.useCustomSearch) {
            this.searchChange.emit('');
        } else {
            this.updateSearchQuery('');
        }
    }

    toggleMobileSearch() {
        this.isMobileSearchActive = !this.isMobileSearchActive;
        if (!this.isMobileSearchActive) {
            // Opcional: limpiar la busqueda al cerrar si lo prefieres,
            // pero usualmente al cerrar el buscador móvil no se limpia el query si ya se buscó.
            // this.clearSearch();
        } else {
            setTimeout(() => {
                this.mobileSearchInput?.nativeElement.focus();
            }, 300); // Dar más tiempo para que termine la animación
        }
    }

    private updateSearchQuery(query: string) {
        const queryParams: any = { ...this.route.snapshot.queryParams };
        if (query) {
            queryParams['search'] = query;
        } else {
            delete queryParams['search'];
        }
        this.router.navigate([], {
            relativeTo: this.route,
            queryParams: queryParams,
            queryParamsHandling: 'merge',
            replaceUrl: true
        });
    }
}
