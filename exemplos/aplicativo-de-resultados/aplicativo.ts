import { randomBytes } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';

import { cpfValido } from '../../comum/cpf.ts';
import type {
  ReceptorMinimo,
  Vinculo,
} from '../../suite-de-conformidade/receptor-minimo/receptor.ts';

type Receptor = Pick<
  ReceptorMinimo,
  | 'metadados'
  | 'iniciarConexao'
  | 'concluirConexao'
  | 'conexaoEmAndamento'
  | 'resultados'
  | 'revogar'
  | 'revogacoesPendentes'
>;

const escapar = (texto: string) => texto.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function pagina(res: ServerResponse, mensagem: string, corpo = '', status = 200) {
  res.writeHead(status, { 'content-type': 'text/html; charset=utf-8' });
  res.end(`<!doctype html><html lang="pt-BR"><meta charset="utf-8">
<meta name="viewport" content="width=device-width"><title>Resultados locais</title>
<h1>Aplicativo de resultados</h1><p>Somente dados sintéticos. Uso local.</p>
<p>${escapar(mensagem)}</p>${corpo}</html>`);
}

function redirecionar(res: ServerResponse, destino: string) {
  res.writeHead(303, { location: destino });
  res.end();
}

async function formulario(req: IncomingMessage): Promise<URLSearchParams> {
  let corpo = '';
  for await (const parte of req) {
    corpo += String(parte);
    if (Buffer.byteLength(corpo) > 4096) throw new Error('Formulário muito grande');
  }
  return new URLSearchParams(corpo);
}

/** Uma sessão de demonstração, sem dados clínicos ou tokens no navegador. */
export async function iniciarAplicativo(
  receptor: Receptor,
  contas: ReadonlyArray<{ cpf: string; usuario: string }>,
  porta = 3000,
) {
  const laboratorio = new URL(String(receptor.metadados.authorization_endpoint)).origin;
  const chaveInicial = randomBytes(32).toString('base64url');
  const sessao = randomBytes(32).toString('base64url');
  const csrf = randomBytes(32).toString('base64url');
  let entradaDisponivel = true;
  let vinculo: Vinculo | undefined;
  let jornadaPendente: string | undefined;
  let ocupado = false;
  let origem = '';
  let mensagem = 'Escolha quem você quer representar nesta demonstração. Não use dados pessoais.';
  const opcoes = contas
    .map(({ cpf, usuario }, indice) => {
      const formatado = cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
      return `<p><label><input type="radio" name="cpf" value="${escapar(cpf)}" required ${indice === 0 ? 'checked' : ''}> <strong>${escapar(usuario)}</strong> · CPF fictício ${escapar(formatado)}</label></p>`;
    })
    .join('');

  const botao = (acao: string, rotulo: string) =>
    `<form method="post" action="${acao}"><input type="hidden" name="csrf" value="${csrf}">
<button>${rotulo}</button></form>`;

  async function atender(req: IncomingMessage, res: ServerResponse) {
    res.setHeader('cache-control', 'no-store');
    res.setHeader('referrer-policy', 'same-origin');
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader(
      'content-security-policy',
      `default-src 'none'; form-action 'self' ${laboratorio}; frame-ancestors 'none'; base-uri 'none'`,
    );
    if (req.headers.host !== new URL(origem).host) return pagina(res, 'Host recusado.', '', 403);
    const url = new URL(req.url ?? '/', origem);
    if (
      req.method === 'GET' &&
      url.pathname === '/' &&
      entradaDisponivel &&
      url.searchParams.get('entrada') === chaveInicial
    ) {
      entradaDisponivel = false;
      res.setHeader('set-cookie', `sessao=${sessao}; HttpOnly; SameSite=Lax; Path=/`);
      return redirecionar(res, '/');
    }
    if (!(req.headers.cookie ?? '').split(';').some((c) => c.trim() === `sessao=${sessao}`))
      return pagina(res, 'Abra o endereço de entrada impresso no terminal.', '', 403);
    if (req.method === 'GET' && url.pathname === '/') {
      const corpo = vinculo
        ? botao('/resultados', 'Ler resultados') + botao('/desconectar', 'Desconectar')
        : jornadaPendente
          ? '<p>Conclua ou recuse a autorização na página do laboratório.</p>'
          : `<form method="post" action="/conectar">
<input type="hidden" name="csrf" value="${csrf}">
<fieldset><legend>Contas de teste</legend>${opcoes}</fieldset>
<p>O CPF (Cadastro de Pessoas Físicas) identifica o titular. Cada conta já tem um número fictício.</p>
<p>Ao conectar, entre na página do laboratório com o usuário escolhido acima. A senha de teste aparece nessa página.</p>
<button>Conectar laboratório</button></form>`;
      return pagina(res, mensagem, corpo);
    }
    if (ocupado) return pagina(res, 'Há uma operação em andamento. Volte ao início.', '', 409);
    ocupado = true;
    try {
      if (req.method === 'GET' && url.pathname === '/retorno') {
        if (!jornadaPendente) return pagina(res, 'Nenhuma conexão em andamento.', '', 400);
        let resultado;
        try {
          resultado = await receptor.concluirConexao(url.toString());
        } finally {
          // Inclui falhas de rede depois de consumir o state na troca do código.
          if (!receptor.conexaoEmAndamento(jornadaPendente)) jornadaPendente = undefined;
        }
        if (resultado.ok) {
          jornadaPendente = undefined;
          vinculo = resultado.vinculo;
          mensagem = 'Titular conferido. A conexão está pronta para ler resultados.';
        } else {
          // Um retorno inválido não deve inutilizar o retorno legítimo ainda pendente.
          if (resultado.motivo !== 'RESPOSTA_INVALIDA') jornadaPendente = undefined;
          mensagem =
            resultado.motivo === 'PATIENT_MISMATCH'
              ? 'PATIENT_MISMATCH: conta do laboratório diferente da conta do aplicativo. Nenhum resultado foi lido.'
              : `Conexão não concluída: ${resultado.motivo}.`;
          if (receptor.revogacoesPendentes.length)
            mensagem += ' Há revogação pendente no provedor; não encerre o processo sem verificar.';
        }
        return redirecionar(res, '/');
      }
      if (req.method !== 'POST') return pagina(res, 'Caminho não encontrado.', '', 404);
      if (
        req.headers.origin !== origem ||
        req.headers['content-type']?.split(';')[0] !== 'application/x-www-form-urlencoded'
      )
        return pagina(res, 'Origem ou formulário recusado.', '', 403);
      const campos = await formulario(req);
      if (campos.get('csrf') !== csrf) return pagina(res, 'Formulário recusado.', '', 403);
      if (url.pathname === '/conectar' && !vinculo && !jornadaPendente) {
        const cpf = (campos.get('cpf') ?? '').replace(/\D/g, '');
        if (!cpfValido(cpf) || !contas.some((conta) => conta.cpf === cpf))
          return pagina(res, 'Escolha uma das contas de teste.', '<a href="/">Voltar</a>', 400);
        const jornada = await receptor.iniciarConexao(
          cpf,
          ['results.read', 'consent.read'],
          'Reunir seus resultados de exames neste aplicativo.',
        );
        jornadaPendente = jornada.state;
        return redirecionar(res, jornada.urlDeAutorizacao);
      }
      if (url.pathname === '/resultados' && vinculo) {
        const recursos = await receptor.resultados(vinculo);
        return pagina(
          res,
          `${recursos.length} laudo(s) recebido(s). Conteúdo FHIR sintético, sem interpretação clínica.`,
          `<pre>${escapar(JSON.stringify(recursos, null, 2))}</pre><a href="/">Voltar</a>`,
        );
      }
      if (url.pathname === '/desconectar' && vinculo) {
        const anterior = vinculo;
        vinculo = undefined;
        const estado = await receptor.revogar(anterior);
        mensagem =
          estado === 'revogado'
            ? 'Desconectado. Tokens descartados e revogação confirmada pelo laboratório.'
            : 'Desconectado localmente. Revogação pendente no laboratório; mantenha o processo aberto e verifique o provedor.';
        return redirecionar(res, '/');
      }
      return pagina(res, 'Operação indisponível.', '<a href="/">Voltar</a>', 409);
    } catch {
      // Não expor respostas OAuth, tokens, CPF ou detalhes de transporte.
      return pagina(
        res,
        'A operação falhou. Se a conexão ficou pendente, reinicie o ambiente sintético.',
        '<a href="/">Voltar</a>',
        502,
      );
    } finally {
      ocupado = false;
    }
  }

  const servidor = createServer((req, res) => {
    void atender(req, res);
  });
  servidor.requestTimeout = 15_000;
  servidor.headersTimeout = 10_000;
  await new Promise<void>((resolver, rejeitar) => {
    servidor.once('error', rejeitar);
    servidor.listen(porta, '127.0.0.1', resolver);
  });
  const endereco = servidor.address();
  if (!endereco || typeof endereco === 'string') throw new Error('Endereço local indisponível');
  origem = `http://127.0.0.1:${endereco.port}`;
  return {
    fechar: async () => {
      // O encerramento não substitui o botão Desconectar, sobretudo com operações em curso.
      await new Promise<void>((resolver, rejeitar) => {
        servidor.close((erro) => (erro ? rejeitar(erro) : resolver()));
        servidor.closeIdleConnections();
      });
    },
    url: `${origem}/?entrada=${chaveInicial}`,
  };
}
