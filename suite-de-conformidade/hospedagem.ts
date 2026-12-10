// Hospedagem da suíte: um servidor HTTPS que faz o papel do backend dos
// receptores de teste (publica o jwks_uri de cada um) e do mantenedor do
// registro (publica participantes.json e a assinatura, que a suíte troca para
// testar a verificação do provedor). Guarda as requisições recebidas (REG-004).
// Na demonstração (`pnpm demonstracao`), também faz a página de retorno do
// aplicativo, que repassa o navegador ao backend dele.

import { readFileSync } from 'node:fs';
import https from 'node:https';

export interface RequisicaoRecebida {
  caminho: string;
  em: number;
}

function enderecoDeRetorno(destino: URL, consultaRecebida: string): string {
  const nomesDoDestino = new Set(destino.searchParams.keys());
  const recebidos = consultaRecebida
    .slice(1)
    .split('&')
    .filter(
      (par) => par && !nomesDoDestino.has(new URLSearchParams(par).keys().next().value ?? ''),
    );
  const retorno = new URL(destino);
  // O destino registrado prevalece; atribuir search preserva os escapes originais.
  retorno.search = [destino.search.slice(1), ...recebidos].filter(Boolean).join('&');
  return retorno.toString();
}

export class Hospedagem {
  readonly arquivos = new Map<string, { tipo: string; conteudo: Buffer }>();
  readonly recebidas: RequisicaoRecebida[] = [];
  readonly redirecionamentos = new Map<string, URL>();
  private readonly paginasDeRepasse = new Set<string>();
  private servidor: https.Server | undefined;

  publicar(caminho: string, conteudo: Buffer | string, tipo = 'application/json'): void {
    this.arquivos.set(caminho, {
      conteudo: Buffer.isBuffer(conteudo) ? conteudo : Buffer.from(conteudo),
      tipo,
    });
  }

  /** Responde 303 para `destino`, preservando sua consulta e os parâmetros recebidos. */
  redirecionar(caminho: string, destino: string): void {
    this.redirecionamentos.set(caminho, new URL(destino));
  }

  /** Só na demonstração: termina a cadeia do formulário antes de sair para o HTTP local. */
  repassarPorPagina(caminho: string, destino: string): void {
    this.redirecionar(caminho, destino);
    this.paginasDeRepasse.add(caminho);
  }

  async iniciar(o: {
    endereco: string;
    porta: number;
    certificado: string;
    chave: string;
  }): Promise<void> {
    this.servidor = https.createServer(
      { cert: readFileSync(o.certificado), key: readFileSync(o.chave), minVersion: 'TLSv1.2' },
      (req, res) => {
        const url = new URL(req.url ?? '/', 'https://hospedagem');
        const caminho = url.pathname;
        this.recebidas.push({ caminho, em: Date.now() });
        const destino = this.redirecionamentos.get(caminho);
        if (req.method === 'GET' && destino) {
          const retorno = enderecoDeRetorno(destino, url.search);
          if (this.paginasDeRepasse.has(caminho)) {
            const atributo = retorno.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
            res.writeHead(200, {
              'Cache-Control': 'no-store',
              'Content-Security-Policy':
                "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
              'Content-Type': 'text/html; charset=utf-8',
              'Referrer-Policy': 'no-referrer',
              'X-Content-Type-Options': 'nosniff',
            });
            res.end(`<!doctype html><html lang="pt-BR"><meta charset="utf-8">
<meta http-equiv="refresh" content="0;url=${atributo}">
<title>Retorno ao aplicativo local</title>
<p>Voltando ao aplicativo de demonstração.</p><a href="${atributo}">Continuar</a></html>`);
            return;
          }
          res.writeHead(303, {
            'Cache-Control': 'no-store',
            Location: retorno,
          });
          res.end();
          return;
        }
        const arquivo = this.arquivos.get(caminho);
        if (req.method !== 'GET' || !arquivo) {
          res.writeHead(404);
          res.end();
          return;
        }
        res.writeHead(200, {
          'Cache-Control': 'no-store',
          'Content-Length': arquivo.conteudo.length,
          'Content-Type': arquivo.tipo,
        });
        res.end(arquivo.conteudo);
      },
    );
    await new Promise<void>((resolver, rejeitar) => {
      this.servidor!.once('error', rejeitar);
      this.servidor!.listen(o.porta, o.endereco, () => resolver());
    });
  }

  async fechar(): Promise<void> {
    const s = this.servidor;
    if (!s) return;
    await new Promise<void>((resolver) => {
      s.close(() => resolver());
      s.closeAllConnections();
    });
  }
}
