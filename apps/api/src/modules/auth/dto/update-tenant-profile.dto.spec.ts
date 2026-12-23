import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdateTenantProfileDto } from './update-tenant-profile.dto';

describe('UpdateTenantProfileDto', () => {
  it('accepts presidenteNome string', async () => {
    const dto = plainToInstance(UpdateTenantProfileDto, {
      nome: 'Igreja Teste',
      presidenteNome: 'Pr. João Silva',
    });

    const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
    expect(errors).toHaveLength(0);
    expect(dto.presidenteNome).toBe('Pr. João Silva');
  });

  it('accepts presidenteNome null', async () => {
    const dto = plainToInstance(UpdateTenantProfileDto, {
      nome: 'Igreja Teste',
      presidenteNome: null,
    });

    const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
    expect(errors).toHaveLength(0);
    expect(dto.presidenteNome).toBeNull();
  });
});
