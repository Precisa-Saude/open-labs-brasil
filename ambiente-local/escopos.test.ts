import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, it } from 'vitest';

import { ambienteValido, opcoesDaLinhaDeComando, validarEscoposDoProvedor } from './gerar.ts';

it('preserva o padrão completo quando não há seleção de escopos', () => {
  expect(opcoesDaLinhaDeComando([]).escoposDoProvedor).toBeUndefined();
});

it('aceita os três escopos do piloto sem editar o gerador', () => {
  expect(
    opcoesDaLinhaDeComando(['--escopos-do-provedor', 'consent.manage, results.read,consent.read'])
      .escoposDoProvedor,
  ).toEqual(['consent.manage', 'results.read', 'consent.read']);
});

it.each([[], [''], ['inventado'], ['results.read'], ['consent.manage', 'consent.manage']])(
  'recusa seleção inválida: %j',
  (...escopos) => {
    expect(() => validarEscoposDoProvedor(escopos as string[])).toThrow();
  },
);

it('não reaproveita um ambiente que anuncia escopos diferentes dos solicitados', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'escopos-do-piloto-'));
  try {
    mkdirSync(join(pasta, 'registro'));
    writeFileSync(join(pasta, 'suite.config.json'), '{}');
    writeFileSync(
      join(pasta, 'registro/participantes.json'),
      JSON.stringify({
        expires_at: new Date(Date.now() + 3 * 86400_000).toISOString(),
        participants: [{ provider: { scopes_supported: ['consent.manage'] }, role: 'provider' }],
      }),
    );
    expect(ambienteValido(pasta)).toBe(true);
    expect(ambienteValido(pasta, ['consent.manage'])).toBe(true);
    expect(ambienteValido(pasta, ['consent.manage', 'results.read'])).toBe(false);
    expect(ambienteValido(pasta, ['results.read'])).toBe(false);
  } finally {
    rmSync(pasta, { recursive: true });
  }
});
