// Execução local de ponta a ponta, em um comando: gera o ambiente local se
// faltar, sobe o servidor de exemplo, executa a suíte inteira contra ele e
// imprime o relatório.
//
//   node suite-de-conformidade/local.ts [--violacao nome ...] [--somente IDS] [--relatorio arquivo.json]
//     [--ambiente pasta-gerada] [--perfil completo|resultados]
//
// Para ver o registro do servidor durante a execução, suba-o à parte
// (pnpm servidor) e use pnpm suite --config ambiente-local/gerado/suite.config.json.

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { ambienteValido, gerarAmbiente, opcoesDaLinhaDeComando } from '../ambiente-local/gerar.ts';
import type { DocumentoDoRegistro } from '../comum/registro.ts';
import { lerConfiguracao } from '../servidor-de-exemplo/configuracao.ts';
import { iniciarServidor } from '../servidor-de-exemplo/servidor.ts';
import { lerArquivo, lerConfiguracaoDaSuite } from './configuracao.ts';
import { Contexto } from './contexto.ts';
import { executarSuite, linhaDeProgresso, relatorioJson, resumoDaExecucao } from './executor.ts';
import { lerPerfil, type PerfilDaSuite } from './perfis.ts';
import { caminhoDoRelatorioLocal } from './relatorios.ts';
import type { Resultado } from './resultado.ts';

export const PASTA_DO_AMBIENTE = resolve(
  dirname(new URL(import.meta.url).pathname),
  '..',
  'ambiente-local',
  'gerado',
);

export async function garantirAmbiente(pasta?: string): Promise<void> {
  const caminho = pasta ?? PASTA_DO_AMBIENTE;
  if (pasta !== undefined) {
    let valido = false;
    try {
      valido = ambienteValido(caminho) && existsSync(join(caminho, 'servidor.config.json'));
    } catch {
      // Configuração malformada também exige uma decisão explícita de regenerar.
    }
    if (!valido)
      throw new Error(
        `O ambiente explícito ${resolve(caminho)} está ausente, incompleto ou expira em até um dia. ` +
          'Confira a pasta e gere novamente com node ambiente-local/gerar.ts --saida <pasta> ' +
          '--forcar, preservando os escopos e portas desejados. Nenhum arquivo foi alterado.',
      );
    return;
  }
  if (ambienteValido(caminho)) return;
  await gerarAmbiente({ ...opcoesDaLinhaDeComando([]), saida: caminho });
}

/** Sobe o servidor de exemplo e o contexto da suíte, executa `fn` e encerra os dois. */
export async function comServidorDeExemplo<T>(
  fn: (ctx: Contexto) => Promise<T>,
  violacoes: string[] = [],
  pasta?: string,
): Promise<T> {
  await garantirAmbiente(pasta);
  const caminho = pasta ?? PASTA_DO_AMBIENTE;
  const servidor = await iniciarServidor(
    lerConfiguracao(join(caminho, 'servidor.config.json'), {
      registrarEmLog: false,
      violacoes,
    }),
  );
  let ctx: Contexto | undefined;
  try {
    ctx = await Contexto.criar(lerConfiguracaoDaSuite(join(caminho, 'suite.config.json')));
    return await fn(ctx);
  } finally {
    await ctx?.encerrar();
    await servidor.fechar();
  }
}

export async function executarContraServidorDeExemplo(
  o: {
    violacoes?: string[];
    ambiente?: string;
    perfil?: PerfilDaSuite;
    somente?: string[];
    aoTerminar?: (r: Resultado) => void;
  } = {},
): Promise<Resultado[]> {
  return comServidorDeExemplo(
    (ctx) =>
      executarSuite(ctx, {
        ...(o.perfil ? { perfil: o.perfil } : {}),
        ...(o.somente ? { somente: o.somente } : {}),
        ...(o.aoTerminar ? { aoTerminar: o.aoTerminar } : {}),
      }),
    o.violacoes ?? [],
    o.ambiente,
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { values } = parseArgs({
    options: {
      ambiente: { type: 'string' },
      perfil: { type: 'string' },
      relatorio: { type: 'string' },
      somente: { type: 'string' },
      violacao: { multiple: true, type: 'string' },
    },
  });
  const parcial =
    values.perfil === 'resultados' || Boolean(values.somente) || Boolean(values.violacao?.length);
  const destinoDoRelatorio = caminhoDoRelatorioLocal(parcial, values.relatorio);
  console.log('Suíte de conformidade do Open Labs Brasil 0.2.2 contra o servidor de exemplo local');
  if (values.violacao?.length) console.log(`Modo de violações: ${values.violacao.join(', ')}`);
  const inicio = Date.now();
  const resultados = await executarContraServidorDeExemplo({
    perfil: lerPerfil(values.perfil),
    ...(values.ambiente ? { ambiente: resolve(values.ambiente) } : {}),
    ...(values.violacao ? { violacoes: values.violacao } : {}),
    ...(values.somente ? { somente: values.somente.split(',').map((s) => s.trim()) } : {}),
    aoTerminar: (r) => console.log(linhaDeProgresso(r)),
  });
  console.log(resumoDaExecucao(resultados));
  console.log(`\nDuração: ${Math.round((Date.now() - inicio) / 1000)} s`);
  if (destinoDoRelatorio) {
    const cfg = lerConfiguracaoDaSuite(
      join(values.ambiente ? resolve(values.ambiente) : PASTA_DO_AMBIENTE, 'suite.config.json'),
    );
    const registro = JSON.parse(
      lerArquivo(cfg, cfg.registro.documento).toString('utf8'),
    ) as DocumentoDoRegistro;
    mkdirSync(dirname(destinoDoRelatorio), { recursive: true });
    writeFileSync(
      destinoDoRelatorio,
      relatorioJson(resultados, {
        escopos_do_provedor: registro.participants.find(
          (p) => p.participant_id === cfg.provedor.participant_id,
        )?.provider?.scopes_supported,
        perfil: lerPerfil(values.perfil),
        provedor: 'servidor de exemplo local',
        recorte_parcial: parcial,
        violacoes: values.violacao ?? [],
      }),
    );
    console.log(`Relatório em ${destinoDoRelatorio}`);
  }
  process.exit(resultados.some((r) => r.situacao === 'reprovado') ? 1 : 0);
}
