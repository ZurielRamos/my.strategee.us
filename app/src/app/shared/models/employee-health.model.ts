export interface HealthItem {
    name: string;
    /** Reacción (alergias) o dosis (medicamentos). */
    detail?: string | null;
}

export interface EmployeeHealth {
    id: number;
    employeeId: string;
    /** "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-" o "NO_SABE". */
    bloodType: string;
    allergies: HealthItem[];
    conditions: HealthItem[];
    medications: HealthItem[];
    otherInfo: string;
}

export type UpdateHealthPayload = Pick<EmployeeHealth, 'bloodType' | 'allergies' | 'conditions' | 'medications' | 'otherInfo'>;
