import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateClientDto } from './client.dto';

/** Igual que el ValidationPipe global de la API (main.ts). */
const parse = (plain: object) => plainToInstance(CreateClientDto, plain, { enableImplicitConversion: true });

describe('CreateClientDto', () => {
    it.each([
        ['false', false],
        ['true', true],
        [false, false],
        [true, true],
    ])('interpreta isActive=%p como %p aunque la conversión implícita esté activa', (raw, expected) => {
        expect(parse({ name: 'A', description: 'B', isActive: raw }).isActive).toBe(expected);
    });

    it('acepta que isActive no venga', async () => {
        const dto = parse({ name: 'A', description: 'B' });
        expect(dto.isActive).toBeUndefined();
        expect(await validate(dto)).toHaveLength(0);
    });

    it('rechaza descripciones de más de 300 caracteres y nombres vacíos', async () => {
        const errors = await validate(parse({ name: '', description: 'x'.repeat(301) }));
        expect(errors.map((e) => e.property).sort()).toEqual(['description', 'name']);
    });
});
