// Executa os testes de requisito e monta o relatório.

import type { Contexto } from './contexto.ts';
import { type PerfilDaSuite, selecionarTestes } from './perfis.ts';
import { emOrdemDeExecucao, emOrdemDoCapitulo } from './requisitos/index.ts';
import type { Teste } from './requisitos/tipos.ts';
import {
  NaoVerificavel,
  Relator,
  Reprovacao,
  type Resultado,
  ROTULO,
  type Situacao,
} from './resultado.ts';

export interface OpcoesDaExecucao {
  /** Chamado ao fim de cada teste. */
  aoTerminar?: (r: Resultado) => void;
  perfil?: PerfilDaSuite;
  /** Identificadores a executar. Vazio: todos. */
  somente?: string[];
}

export async function executarTeste(ctx: Contexto, t: Teste): Promise<Resultado> {
  const r = new Relator();
  const inicio = Date.now();
  let situacao: Situacao = 'aprovado';
  let motivo = '';
  try {
    await t.executar(ctx, r);
    if (r.parcial) {
      situacao = 'nao_verificavel';
      motivo = r.parcial;
    }
  } catch (e) {
    if (e instanceof Reprovacao) {
      situacao = 'reprovado';
      motivo = e.message;
    } else if (e instanceof NaoVerificavel) {
      situacao = 'nao_verificavel';
      motivo = e.message;
    } else {
      situacao = 'reprovado';
      motivo = `erro durante o teste: ${(e as Error).message}`;
    }
  }
  return {
    duracaoMs: Date.now() - inicio,
    evidencias: r.evidencias,
    id: t.id,
    motivo,
    situacao,
    titulo: t.titulo,
  };
}

export async function executarSuite(ctx: Contexto, o: OpcoesDaExecucao = {}): Promise<Resultado[]> {
  if (
    o.perfil === 'resultados' &&
    !['consent.manage', 'results.read', 'consent.read'].every((s) =>
      ctx.provedor.provider!.scopes_supported.some((suportado) => suportado === s),
    )
  )
    throw new Error(
      'O perfil resultados exige consent.manage, results.read e consent.read no registro.',
    );
  const testes = emOrdemDeExecucao(selecionarTestes(o.perfil ?? 'completo', o.somente));
  const resultados: Resultado[] = [];
  for (const t of testes) {
    const r = await executarTeste(ctx, t);
    resultados.push(r);
    o.aoTerminar?.(r);
  }
  return emOrdemDoCapitulo(resultados);
}

export function linhaDeProgresso(r: Resultado): string {
  const marca = { aprovado: 'ok  ', nao_verificavel: 'n/v ', reprovado: 'FALHA' }[r.situacao];
  const detalhe = r.situacao === 'aprovado' ? '' : `\n         ${r.motivo}`;
  return `  ${marca} ${r.id.padEnd(8)} ${r.titulo} (${r.duracaoMs} ms)${detalhe}`;
}

export function resumoDaExecucao(resultados: Resultado[]): string {
  const conta = (s: Situacao) => resultados.filter((r) => r.situacao === s).length;
  const linhas = [
    '',
    `Requisitos executados: ${resultados.length}`,
    `  ${ROTULO.aprovado}: ${conta('aprovado')}`,
    `  ${ROTULO.reprovado}: ${conta('reprovado')}`,
    `  ${ROTULO.nao_verificavel}: ${conta('nao_verificavel')}`,
  ];
  const reprovados = resultados.filter((r) => r.situacao === 'reprovado');
  if (reprovados.length)
    linhas.push('', 'Reprovados:', ...reprovados.map((r) => `  ${r.id}: ${r.motivo}`));
  const nv = resultados.filter((r) => r.situacao === 'nao_verificavel');
  if (nv.length)
    linhas.push(
      '',
      'Não verificáveis automaticamente:',
      ...nv.map((r) => `  ${r.id}: ${r.motivo}`),
    );
  return linhas.join('\n');
}

export function relatorioJson(
  resultados: Resultado[],
  extra: Record<string, unknown> = {},
): string {
  return JSON.stringify(
    {
      especificacao: '0.2.2',
      gerado_em: new Date().toISOString(),
      protocolo: '0.2',
      ...extra,
      resultados: resultados.map((r) => ({
        duracao_ms: r.duracaoMs,
        evidencias: r.evidencias,
        id: r.id,
        motivo: r.motivo,
        situacao: ROTULO[r.situacao],
        titulo: r.titulo,
      })),
    },
    null,
    2,
  );
}
