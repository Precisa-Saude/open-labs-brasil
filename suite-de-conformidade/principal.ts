// Suíte de conformidade do Open Labs Brasil, lado do provedor.
//
//   node suite-de-conformidade/principal.ts --config minha-configuracao.json
//     [--perfil completo|resultados] [--somente AUT-001,CNS-002] [--relatorio relatorio.json]
//
// Código de saída 0 quando nenhum requisito é reprovado, 1 quando algum é, e 2
// quando a suíte não consegue começar (configuração ou registro inválidos).

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';

import { lerConfiguracaoDaSuite } from './configuracao.ts';
import { Contexto } from './contexto.ts';
import { executarSuite, linhaDeProgresso, relatorioJson, resumoDaExecucao } from './executor.ts';
import { lerPerfil, type PerfilDaSuite, selecionarTestes } from './perfis.ts';
import { protegerRelatorioCompleto } from './relatorios.ts';

const { values } = parseArgs({
  options: {
    config: { type: 'string' },
    perfil: { type: 'string' },
    relatorio: { type: 'string' },
    somente: { type: 'string' },
  },
});

if (!values.config) {
  console.error(
    'Uso: node suite-de-conformidade/principal.ts --config <arquivo> [--perfil completo|resultados] [--somente IDS] [--relatorio arquivo.json]',
  );
  process.exit(2);
}

let ctx: Contexto;
let perfil: PerfilDaSuite;
const somente = values.somente?.split(',').map((s) => s.trim());
try {
  perfil = lerPerfil(values.perfil);
  selecionarTestes(perfil, somente);
  protegerRelatorioCompleto(values.relatorio, perfil === 'resultados' || Boolean(values.somente));
  if (values.relatorio) mkdirSync(dirname(values.relatorio), { recursive: true });
  ctx = await Contexto.criar(lerConfiguracaoDaSuite(values.config));
} catch (e) {
  console.error(`A suíte não pôde começar: ${(e as Error).message}`);
  process.exit(2);
}

console.log(
  `Suíte de conformidade do Open Labs Brasil 0.2.2 contra ${ctx.provedor.display_name} (${ctx.issuer})`,
);
const resultados = await executarSuite(ctx, {
  perfil,
  ...(somente ? { somente } : {}),
  aoTerminar: (r) => console.log(linhaDeProgresso(r)),
}).finally(() => ctx.encerrar());
console.log(resumoDaExecucao(resultados));
if (values.relatorio) {
  writeFileSync(
    values.relatorio,
    relatorioJson(resultados, {
      escopos_do_provedor: ctx.provedor.provider!.scopes_supported,
      perfil,
      provedor: ctx.issuer,
      recorte_parcial: values.perfil === 'resultados' || Boolean(values.somente),
    }),
  );
  console.log(`\nRelatório em ${values.relatorio}`);
}
process.exit(resultados.some((r) => r.situacao === 'reprovado') ? 1 : 0);
