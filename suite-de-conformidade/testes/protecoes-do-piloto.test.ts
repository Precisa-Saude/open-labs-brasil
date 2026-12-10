import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { expect, it, vi } from 'vitest';

import * as ambiente from '../../ambiente-local/gerar.ts';
import { garantirAmbiente } from '../local.ts';
import {
  caminhoDoRelatorioLocal,
  protegerRelatorioCompleto,
  RELATORIO_COMPLETO,
  RELATORIO_PARCIAL,
} from '../relatorios.ts';

vi.mock('../../ambiente-local/gerar.ts', async (original) => ({
  ...(await original<typeof import('../../ambiente-local/gerar.ts')>()),
  gerarAmbiente: vi.fn(),
}));

it('recusa ambiente explícito ausente sem gerar outro nas portas padrão', async () => {
  const pasta = mkdtempSync(join(tmpdir(), 'piloto-ausente-'));
  try {
    await expect(garantirAmbiente(pasta)).rejects.toThrow('gere novamente');
    expect(ambiente.gerarAmbiente).not.toHaveBeenCalled();
  } finally {
    rmSync(pasta, { recursive: true });
  }
});

it('preserva os bytes de ambiente explícito expirando e informa como corrigir', async () => {
  const pasta = mkdtempSync(join(tmpdir(), 'piloto-expirando-'));
  try {
    mkdirSync(join(pasta, 'registro'));
    writeFileSync(join(pasta, 'suite.config.json'), '{}');
    writeFileSync(join(pasta, 'servidor.config.json'), '{"portas":{"publica":18443}}');
    const registro = JSON.stringify({
      expires_at: new Date(Date.now() + 3600_000).toISOString(),
      participants: [],
    });
    writeFileSync(join(pasta, 'registro/participantes.json'), registro);
    await expect(garantirAmbiente(pasta)).rejects.toThrow('escopos e portas');
    expect(readFileSync(join(pasta, 'registro/participantes.json'), 'utf8')).toBe(registro);
    expect(ambiente.gerarAmbiente).not.toHaveBeenCalled();
  } finally {
    rmSync(pasta, { recursive: true });
  }
});

it('mantém o relatório completo por padrão e separa execuções parciais', () => {
  expect(caminhoDoRelatorioLocal(false)).toBe(RELATORIO_COMPLETO);
  expect(caminhoDoRelatorioLocal(true)).toBe(RELATORIO_PARCIAL);
  expect(caminhoDoRelatorioLocal(true, 'relatorios/meu-recorte.json')).toBe(
    'relatorios/meu-recorte.json',
  );
});

it('regenera a pasta padrão quando o registro válido anuncia só resultados', async () => {
  const restritos = ['consent.manage', 'results.read', 'consent.read'];
  const validar = vi
    .spyOn(ambiente, 'ambienteValido')
    .mockImplementationOnce(
      (_pasta, esperados) => !esperados || esperados.every((e) => restritos.includes(e)),
    );
  try {
    await garantirAmbiente();
    expect(ambiente.gerarAmbiente).toHaveBeenCalledOnce();
  } finally {
    validar.mockRestore();
    vi.mocked(ambiente.gerarAmbiente).mockClear();
  }
});

it('recusa sobrescrever a fonte de cobertura em execução parcial, mesmo por caminho absoluto', () => {
  expect(() => caminhoDoRelatorioLocal(true, RELATORIO_COMPLETO)).toThrow('cobertura');
  expect(() => protegerRelatorioCompleto(resolve(RELATORIO_COMPLETO), true)).toThrow('cobertura');
  expect(() => protegerRelatorioCompleto(undefined, true)).not.toThrow();
  expect(() => protegerRelatorioCompleto(RELATORIO_COMPLETO, false)).not.toThrow();
});
