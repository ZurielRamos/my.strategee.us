import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNumber, Max, Min } from 'class-validator';
import { BenefitType } from '@modules/core/benefits/enums/benefit-type.enum';

export class PositionBenefitDto {
    @ApiProperty({ enum: BenefitType, example: BenefitType.HOME_OFFICE })
    @IsEnum(BenefitType)
    benefitType: BenefitType;

    @ApiProperty({ example: 2, description: 'Días disponibles por mes' })
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0)
    @Max(31)
    monthlyQuota: number;
}
