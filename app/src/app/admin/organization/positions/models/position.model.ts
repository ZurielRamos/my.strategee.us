export enum RiskLevel {
    I = 'I',
    II = 'II',
    III = 'III',
    IV = 'IV',
    V = 'V'
}

export interface PositionBenefit {
    benefitType: string;
    monthlyQuota: number;
}
export interface Position {
    id: string;
    name: string;
    riskLevel: RiskLevel;
    idoLimit: number;
    benefits: PositionBenefit[] | null;
}

export interface CreatePositionDto {
    name: string;
    riskLevel: RiskLevel;
    idoLimit: number;
    benefits: PositionBenefit[];
}

export interface UpdatePositionDto {
    name?: string;
    riskLevel?: RiskLevel;
    idoLimit?: number;
    benefits?: PositionBenefit[];
}
