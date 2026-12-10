import { readFileSync } from 'node:fs';
import { rootCertificates } from 'node:tls';

import type { JWK } from 'jose';

import type { ConfiguracaoDaDemonstracao } from '../../ambiente-local/demonstracao.ts';
import { baixarRegistro, type ChaveDoRegistro, verificarCandidato } from '../../comum/registro.ts';
import { ReceptorMinimo } from '../../suite-de-conformidade/receptor-minimo/receptor.ts';

/** Somente arquivos e âncoras de confiança gerados pela demonstração local. */
export async function prepararReceptor(caminho: string) {
  const cfg = JSON.parse(readFileSync(caminho, 'utf8')) as ConfiguracaoDaDemonstracao;
  const ca = [...rootCertificates, readFileSync(cfg.ca_confiavel, 'utf8')].join('\n');
  const baixado = await baixarRegistro(cfg.registro.documento, { ca });
  if ('erro' in baixado) throw new Error(baixado.erro);
  const iniciais = JSON.parse(readFileSync(cfg.registro.chaves_iniciais, 'utf8')) as {
    keys: ChaveDoRegistro[];
  };
  const verificado = await verificarCandidato({
    ...baixado,
    agora: new Date(),
    ambiente: 'pilot',
    chavesConfiaveis: iniciais.keys,
  });
  if (!verificado.aceito) throw new Error(`Registro recusado em ${verificado.passo}`);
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
  await receptor.descobrir();
  return {
    certificadoDaAc: cfg.ca_confiavel,
    contas: cfg.pacientes.map(({ cpf, usuario }) => ({ cpf, usuario })),
    receptor,
  };
}
