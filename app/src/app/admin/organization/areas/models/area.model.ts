export interface AreaManager {
    id: string;
    firstName: string;
    lastName: string;
}

export interface Area {
    id: string;
    name: string;
    costCenterCode?: string;
    description?: string;
    /** Encargados: aprueban o rechazan las solicitudes de los empleados del área */
    managers?: AreaManager[];
}

export interface CreateAreaDto {
    name: string;
    costCenterCode?: string;
    description?: string;
    managerIds?: string[];
}

export interface UpdateAreaDto {
    name?: string;
    costCenterCode?: string;
    description?: string;
    /** Si se omite, los encargados no cambian */
    managerIds?: string[];
}
