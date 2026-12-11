import { Routes } from '@angular/router';

export const routes: Routes = [
    {
        path: '',
        loadComponent: () => import('./layout/admin-layout.component').then(m => m.AdminLayoutComponent),
        children: [
            {
                path: 'dashboard',
                loadComponent: () => import('./dashboard/dashboard.page').then(m => m.DashboardPage)
            },
            {
                path: 'organization',
                loadComponent: () => import('./organization/organization.page').then(m => m.OrganizationPage)
            },
            {
                path: 'organization/companies',
                loadComponent: () => import('./organization/companies/companies.page').then(m => m.CompaniesPage)
            },
            {
                path: 'organization/locations',
                loadComponent: () => import('./organization/locations/locations.page').then(m => m.LocationsPage)
            },
            {
                path: 'organization/schedules',
                loadComponent: () => import('./organization/schedules/schedules.page').then(m => m.SchedulesPage)
            },
            {
                path: 'organization/positions',
                loadComponent: () => import('./organization/positions/positions.page').then(m => m.PositionsPage)
            },
            {
                path: 'organization/areas',
                loadComponent: () => import('./organization/areas/areas.page').then(m => m.AreasPage)
            },
            {
                path: 'operation',
                loadComponent: () => import('./operation/operation.page').then(m => m.OperationPage)
            },
            {
                path: 'operation/clients',
                loadComponent: () => import('./operation/clients/clients.page').then(m => m.ClientsPage)
            },
            {
                path: 'operation/clients/:id',
                loadComponent: () => import('./operation/clients/client-detail/client-detail.page').then(m => m.ClientDetailPage)
            },
            {
                path: 'operation/projects',
                loadComponent: () => import('./operation/projects/projects.page').then(m => m.ProjectsPage)
            },
            {
                path: 'operation/minutes',
                loadComponent: () => import('./operation/minutes/minutes.page').then(m => m.AdminMinutesPage)
            },
            {
                // Mismas pantallas del empleado: sin evento de calendario y volviendo al panel.
                path: 'operation/minutes/new',
                loadComponent: () => import('../employee/calendar/create-minute/create-minute.page').then(m => m.CreateMinutePage),
                data: { standalone: true, backUrl: '/admin/operation/minutes', detailBase: '/admin/operation/minutes' }
            },
            {
                path: 'operation/minutes/:id',
                loadComponent: () => import('../employee/minutes/minute-detail/minute-detail.page').then(m => m.MinuteDetailPage),
                data: { basePath: '/admin/operation/minutes' }
            },
            {
                path: 'operation/minutes/:id/edit',
                loadComponent: () => import('../employee/minutes/edit-minute/edit-minute.page').then(m => m.EditMinutePage),
                data: { basePath: '/admin/operation/minutes' }
            },
            {
                path: 'operation/projects/:id',
                loadComponent: () => import('./operation/projects/project-detail/project-detail.page').then(m => m.ProjectDetailPage)
            },
            {
                path: 'employees',
                loadComponent: () => import('./employees/employees.page').then(m => m.EmployeesPage)
            },
            {
                path: 'employees/:id',
                loadComponent: () => import('./employees/employee-detail/employee-detail.page').then(m => m.EmployeeDetailPage)
            },
            {
                path: 'media',
                loadComponent: () => import('./media/media.page').then(m => m.MediaPage)
            },
            {
                path: 'finance',
                loadComponent: () => import('./finance/finance.page').then(m => m.FinancePage)
            },
            {
                path: 'finance/global-parameters',
                loadComponent: () => import('./finance/global-parameters/global-parameters.page').then(m => m.GlobalParametersPage)
            },
            {
                path: 'requests',
                loadComponent: () => import('./requests/requests.page').then(m => m.AdminRequestsPage)
            },
            {
                path: 'settings',
                loadComponent: () => import('./settings/settings.page').then(m => m.AdminSettingsPage)
            },
            {
                path: 'settings/whatsapp-devices',
                loadComponent: () => import('./settings/whatsapp-devices/whatsapp-devices.page').then(m => m.WhatsappDevicesPage)
            },
            {
                path: 'trainings',
                loadComponent: () => import('./trainings/trainings.page').then(m => m.TrainingsPage)
            },
            {
                path: 'trainings/:id',
                loadComponent: () => import('./trainings/training-detail/training-detail.page').then(m => m.TrainingDetailPage)
            },
            {
                path: 'inventory',
                loadChildren: () => import('./inventory/inventory.routes').then(m => m.inventoryRoutes)
            },
            {
                path: '',
                redirectTo: 'dashboard',
                pathMatch: 'full'
            }
        ]
    }
];
