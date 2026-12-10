// A demonstração serve um aplicativo que só conhece demonstracao.json: ele
// baixa e verifica o registro, conecta o paciente na página do laboratório,
// recebe o navegador de volta pela página de retorno e lê os laudos.

import { readFileSync } from 'node:fs';
import { rootCertificates } from 'node:tls';

import type { JWK } from 'jose';
import { describe, expect, it } from 'vitest';

import { baixarRegistro, type ChaveDoRegistro, verificarCandidato } from '../comum/registro.ts';
import { Hospedagem } from '../suite-de-conformidade/hospedagem.ts';
import {
  Navegador,
  pacienteNoNavegador,
} from '../suite-de-conformidade/receptor-minimo/jornada.ts';
import { ReceptorMinimo } from '../suite-de-conformidade/receptor-minimo/receptor.ts';
import { type ConfiguracaoDaDemonstracao, iniciarDemonstracao } from './demonstracao.ts';

function destinoDoRepasse(html: string): string {
  const atributo = /<a href="([^"]+)">Continuar<\/a>/.exec(html)?.[1];
  if (!atributo) throw new Error('Página de repasse sem link de retorno');
  return atributo.replace(/&#(\d+);/g, (_, codigo: string) => String.fromCharCode(Number(codigo)));
}

describe('pnpm demonstracao', () => {
  it('um aplicativo que só lê demonstracao.json conecta o paciente e lê os laudos', async () => {
    const nome = 'Aplicativo de demonstração do teste';
    const retornoPara = 'http://localhost:3999/api/lab-access/retorno?tenant=teste';
    const demonstracao = await iniciarDemonstracao({ nome, retornoPara });
    try {
      const cfg = JSON.parse(
        readFileSync(demonstracao.configuracao, 'utf8'),
      ) as ConfiguracaoDaDemonstracao;
      expect(cfg.cliente.nome).toBe(nome);
      const ca = [...rootCertificates, readFileSync(cfg.ca_confiavel, 'utf8')].join('\n');

      // O registro vem da hospedagem, por HTTPS, e passa em V1 a V14.
      const baixado = await baixarRegistro(cfg.registro.documento, {
        ca,
        urlDaAssinatura: cfg.registro.assinatura,
      });
      if ('erro' in baixado) throw new Error(baixado.erro);
      const iniciais = JSON.parse(readFileSync(cfg.registro.chaves_iniciais, 'utf8')) as {
        keys: ChaveDoRegistro[];
      };
      const verificado = await verificarCandidato({
        ...baixado,
        agora: new Date(),
        ambiente: cfg.ambiente,
        chavesConfiaveis: iniciais.keys,
      });
      if (!verificado.aceito) throw new Error(`registro recusado em ${verificado.passo}`);

      const receptor = new ReceptorMinimo({
        ca,
        certificado: {
          cert: readFileSync(cfg.cliente.certificado),
          key: readFileSync(cfg.cliente.chave_do_certificado),
        },
        chaveDeAssinatura: JSON.parse(readFileSync(cfg.cliente.chave_de_assinatura, 'utf8')) as JWK,
        clientId: cfg.cliente.client_id,
        participantIdDoProvedor: cfg.provedor.participant_id,
        registro: verificado.documento,
      });
      // Autenticação do cliente: o servidor busca o jwks_uri na hospedagem.
      await receptor.descobrir();

      const ana = cfg.pacientes.find((p) => p.usuario === 'ana')!;
      const jornada = await receptor.iniciarConexao(ana.cpf);
      const nav = new Navegador(ca);
      const retorno = await pacienteNoNavegador(
        nav,
        jornada.urlDeAutorizacao,
        ana.usuario,
        'aprovar',
        (html) => expect(html).toContain(nome),
      );
      expect(retorno.startsWith(`${cfg.cliente.redirect_uri}?`)).toBe(true);

      // A página de retorno repassa o navegador ao backend, com a consulta intacta.
      const repasse = await nav.pedir(retorno);
      // Uma resposta 200 termina a cadeia governada pelo form-action do laboratório.
      // O refresh inicia outra navegação sem incluir HTTP na CSP do laboratório.
      expect(repasse.status).toBe(200);
      expect(repasse.location).toBeUndefined();
      expect(repasse.html).toContain('<meta http-equiv="refresh"');
      const destino = new URL(destinoDoRepasse(repasse.html));
      const backend = new URL(retornoPara);
      expect(`${destino.origin}${destino.pathname}`).toBe(`${backend.origin}${backend.pathname}`);
      expect(destino.searchParams.get('tenant')).toBe('teste');
      for (const [chave, valor] of new URL(retorno).searchParams) {
        expect(destino.searchParams.get(chave)).toBe(valor);
      }

      const retornoComEscapes = await nav.pedir(`${retorno}&tenant=outro&exemplo=a%20b%2Fc`);
      expect(destinoDoRepasse(retornoComEscapes.html)).toContain('exemplo=a%20b%2Fc');
      expect(new URL(destinoDoRepasse(retornoComEscapes.html)).searchParams.get('tenant')).toBe(
        'teste',
      );

      const conexao = await receptor.concluirConexao(destino.toString());
      if (!conexao.ok) throw new Error(`conexão falhou: ${conexao.motivo} ${conexao.detalhe}`);
      expect((await receptor.resultados(conexao.vinculo)).length).toBeGreaterThan(0);
      // O state foi consumido. Um novo retorno não deve prender a interface.
      expect(receptor.conexaoEmAndamento(jornada.state)).toBe(false);
      expect(await receptor.concluirConexao(destino.toString())).toMatchObject({
        motivo: 'RESPOSTA_INVALIDA',
        ok: false,
      });
      const incompleta = await receptor.iniciarConexao(ana.cpf);
      const callback = new URL(cfg.cliente.redirect_uri);
      callback.searchParams.set('state', incompleta.state);
      callback.searchParams.set('iss', 'https://outro.example');
      expect(await receptor.concluirConexao(callback.toString())).toMatchObject({
        motivo: 'RESPOSTA_INVALIDA',
        ok: false,
      });
      expect(receptor.conexaoEmAndamento(incompleta.state)).toBe(true);
      callback.searchParams.set('iss', receptor.provedor.provider!.issuer);
      expect(await receptor.concluirConexao(callback.toString())).toMatchObject({
        detalhe: 'sem code',
        motivo: 'RESPOSTA_INVALIDA',
        ok: false,
      });
      expect(receptor.conexaoEmAndamento(incompleta.state)).toBe(false);
    } finally {
      await demonstracao.fechar();
    }
  });

  it('recusa um destino relativo ao registrar o redirecionamento', () => {
    const hospedagem = new Hospedagem();
    expect(() => hospedagem.redirecionar('/demonstracao/retorno', '/retorno')).toThrow(TypeError);
  });
});
