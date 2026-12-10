import { expect, it } from 'vitest';

import { Contexto } from '../contexto.ts';
import { executarSuite } from '../executor.ts';
import { IDS_DO_PILOTO_DE_RESULTADOS, lerPerfil, selecionarTestes } from '../perfis.ts';
import { TODOS_OS_TESTES } from '../requisitos/index.ts';

it('mantém todos os testes no perfil padrão', () => {
  expect(lerPerfil()).toBe('completo');
  expect(selecionarTestes('completo')).toEqual(TODOS_OS_TESTES);
});

it('seleciona o recorte auditado sem testes de catálogo, agenda ou registro', () => {
  const ids = selecionarTestes('resultados').map((t) => t.id);
  expect(ids).toHaveLength(62);
  expect(new Set(ids)).toEqual(new Set(IDS_DO_PILOTO_DE_RESULTADOS));
  expect(ids.every((id) => !/^(CAT|UNI|AGE|AGD|REG)-/.test(id))).toBe(true);
  expect(ids).not.toContain('API-008');
  expect(ids).not.toContain('SEG-006');
});

it('restringe --somente ao perfil e recusa erros de digitação', () => {
  expect(selecionarTestes('resultados', ['RES-007']).map((t) => t.id)).toEqual(['RES-007']);
  expect(() => selecionarTestes('resultados', ['CAT-001'])).toThrow('fora do perfil');
  expect(() => selecionarTestes('completo', ['RES-999'])).toThrow('desconhecido');
  expect(() => lerPerfil('resultado')).toThrow('Perfil desconhecido');
});

it('os pedidos padrão de consentimento acompanham os escopos declarados', () => {
  const ctx = Object.create(Contexto.prototype) as Contexto;
  ctx.deslocamentoMs = 0;
  Object.defineProperty(ctx, 'provedor', {
    value: { provider: { scopes_supported: ['consent.manage', 'results.read', 'consent.read'] } },
  });
  expect(ctx.escoposDePaciente).toEqual(['results.read', 'consent.read']);
  expect(ctx.corpoDeConsentimento().scopes).toEqual(['results.read', 'consent.read']);
  expect(ctx.corpoDeConsentimento({ escopos: ['appointment.write'] }).scopes).toEqual([
    'appointment.write',
  ]);
});

it('recusa o perfil de resultados sem os três escopos antes de executar testes', async () => {
  const ctx = {
    provedor: { provider: { scopes_supported: ['consent.manage', 'results.read'] } },
  } as unknown as Contexto;
  await expect(executarSuite(ctx, { perfil: 'resultados' })).rejects.toThrow(
    'exige consent.manage, results.read e consent.read',
  );
});
