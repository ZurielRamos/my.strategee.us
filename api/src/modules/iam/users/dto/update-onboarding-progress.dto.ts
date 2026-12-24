import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsString, Matches, MaxLength } from 'class-validator';

export const ONBOARDING_STATUSES = ['COMPLETED', 'SKIPPED'] as const;

export class UpdateOnboardingProgressDto {
    @ApiProperty({ example: 'requests', description: 'Identificador del tutorial' })
    @IsString()
    @MaxLength(50)
    @Matches(/^[a-z0-9-]+$/, { message: 'tutorialId inválido' })
    tutorialId: string;

    @ApiProperty({ enum: ONBOARDING_STATUSES })
    @IsIn(ONBOARDING_STATUSES)
    status: (typeof ONBOARDING_STATUSES)[number];
}
