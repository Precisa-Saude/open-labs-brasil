# Roteiro do piloto para laboratórios

2026-11-17, especificação 0.2.2. Para a equipe de um laboratório que quer experimentar o protocolo em homologação. O resumo do desenho está em [apresentacao-para-laboratorios.md](apresentacao-para-laboratorios.md), e o detalhe das ferramentas, em [servidor-e-suite.md](servidor-e-suite.md).

## Contato

| Assunto | Canal |
| --- | --- |
| Dúvidas, ambiguidades do texto, resultado da suíte | [Issue](https://github.com/Precisa-Saude/open-labs-brasil/issues) neste repositório, que é público |
| O que não cabe em issue pública | open-labs@precisa-saude.com.br |
| Falha de segurança | Em privado, pelos canais do [SECURITY.md](../SECURITY.md) |

## O que existe e o que não existe hoje

| Existe | Não existe ainda |
| --- | --- |
| Especificação 0.2.2, com requisitos numerados | Teste contra um laboratório real |
| Servidor de exemplo com dados sintéticos | Registro de participantes real. O piloto usa um registro de teste, gerado na máquina de quem testa |
| Suíte de conformidade do lado do provedor, com 132 requisitos | Ambiente de teste hospedado |
| Receptor mínimo, que faz a jornada de ponta a ponta contra o servidor de exemplo | Suíte do lado do receptor (requisitos RCP) |
| Perfis FHIR publicados nas URLs canônicas, em JSON, com [índice](https://fhir-brasil.dev.br/ig/) e [pacote](https://fhir-brasil.dev.br/ig/package.tgz) para o validador. O fonte em FSH está no [guia de implementação](https://github.com/Precisa-Saude/fhir-brasil/tree/main/ig) | Pacote do guia em registro de pacotes FHIR. Baixe o `package.tgz` do endereço ao lado |
| Leitura da LGPD que orientou o desenho ([capítulo 1](../especificacao/01-visao-geral-e-papeis.md), seção 1.7) | Parecer jurídico e modelo de contrato entre laboratório e aplicativo |

O piloto roda só em homologação, com pacientes de teste. Paciente real, só com consentimento real ([capítulo 7](../especificacao/07-perfil-de-seguranca.md), seção 7.10).

## O menor piloto: só resultados

Um provedor declara no registro os escopos que implementa (`scopes_supported`), então o piloto pode começar por `results.read` e `consent.read`, mais `consent.manage`, que todo fluxo com paciente exige. Catálogo, unidades, agenda, agendamento e página de pagamento ficam para depois.

| O laboratório constrói | Onde está |
| --- | --- |
| Servidor de autorização com PAR, PKCE, `private_key_jwt` e tokens vinculados ao certificado, nas concessões `authorization_code`, `refresh_token` e `client_credentials` | [Capítulo 7](../especificacao/07-perfil-de-seguranca.md), [capítulo 5](../especificacao/05-api.md), seções 5.2 e 5.3 |
| Tela de aprovação depois do login que o paciente já usa, e página em que ele vê e revoga | [Capítulo 4](../especificacao/04-ciclo-de-vida-do-consentimento.md), seção 4.4 |
| `POST`, `GET` e `DELETE /consents`, com os cinco estados | Capítulo 4 e capítulo 5, seção 5.4 |
| Leitura FHIR R4 de `DiagnosticReport`, `Observation`, `Patient/{id}` e `Consent`, e o `/metadata` | Capítulo 5, seções 5.5.1 e 5.5.6 a 5.5.8 |
| Terminação mTLS que confere o certificado do aplicativo contra o registro, e a leitura periódica do registro | Capítulo 7, seção 7.5, e [capítulo 8](../especificacao/08-registro-de-participantes.md) |

### Experimentar o recorte de resultados

Para experimentar só na máquina local, gere um ambiente separado, dentro da pasta `relatorios/` que o Git ignora. Este exemplo usa exclusivamente o servidor sintético. Os escopos do provedor são configuráveis pela linha de comando; os receptores de teste continuam habilitados para todos os escopos, para permitir casos negativos.

```sh
node ambiente-local/gerar.ts --saida relatorios/ambiente-piloto-resultados \
  --escopos-do-provedor consent.manage,results.read,consent.read \
  --porta-publica 18443 --porta-mtls 18444 \
  --porta-controle 18445 --porta-hospedagem 19443
node suite-de-conformidade/local.ts --ambiente relatorios/ambiente-piloto-resultados \
  --perfil resultados --relatorio relatorios/piloto-resultados.json
```

Se a pasta já existir, use `--forcar` no gerador para substituir apenas esse ambiente de teste. Com `--ambiente`, a execução recusa uma pasta ausente, incompleta ou cujo registro expire em até um dia; ela não regenera arquivos nem troca portas ou escopos. Repita o comando do gerador com as opções desejadas. Não versione as chaves geradas. As portas acima permitem rodar este recorte sem disputar as portas padrão; outra execução nessas mesmas portas ainda conflita.

O perfil `resultados` executa 62 verificações: SEG-001, SEG-002, SEG-008; AUT-001 a AUT-007, AUT-012 a AUT-015, AUT-017, AUT-018, AUT-020, AUT-024 a AUT-027; CNS-001 a CNS-026; API-005, API-011; RES-001 a RES-009; ERR-001, ERR-004, ERR-006 e ERR-007. Os pedidos padrão de consentimento e PAR usam os escopos de paciente declarados pelo provedor. Pedidos negativos explícitos continuam pedindo escopos inválidos ou não suportados.

Esse comando foi executado contra o servidor de exemplo com **somente os três escopos declarados**: 59 aprovados, nenhum reprovado e 3 não verificáveis automaticamente (AUT-024, CNS-008 e CNS-023). Isso comprova a execução desse recorte com os dados sintéticos, não a conformidade de um laboratório real.

O recorte não cobre todos os requisitos aplicáveis a resultados. Os testes REG ficaram fora porque usam `catalog.read` para observar a aceitação de candidatos ao registro. Outros testes de SEG, AUT, API e ERR também usam catálogo, unidades, agenda ou agendamento como controles positivos. API-008, por exemplo, tenta criar um agendamento; API-009 exige todos os tipos de recursos no CapabilityStatement. Omiti-los não os torna aprovados ou dispensados pela especificação. Confira registro, vinculação do token ao certificado, erros e regras comuns da API separadamente antes de considerar o provedor pronto.

`ERR-001` e `ERR-004` inspecionam o histórico produzido pelos demais testes. Use o perfil inteiro para reproduzir essa evidência; rodar esses dois sozinhos não provoca os erros necessários. A opção `--somente` restringe o perfil e recusa identificadores desconhecidos ou fora dele.

Para um laboratório externo, siga os passos 3 a 5 abaixo, com outra pasta e endereços alcançáveis. O relatório identifica o perfil, os escopos do registro e que a execução é um recorte parcial. `--perfil resultados` apenas seleciona testes: não configura os escopos do provedor. Sem `--perfil`, a suíte mantém a execução completa, inclusive quando o registro anuncia apenas parte dos escopos.

No executor local, `--perfil resultados` ou `--somente` sem `--relatorio` grava em `relatorios/conformidade-servidor-de-exemplo-parcial.json`. Uma execução parcial não pode sobrescrever `relatorios/conformidade-servidor-de-exemplo.json`, que alimenta a cobertura.

## Antes de começar

Quatro perguntas decidem o custo. Vale responder antes de escrever código, e a resposta ajuda a especificação mesmo quando é "não".

- [ ] **LOINC.** Todo resultado sai com código LOINC e unidade UCUM? A especificação exige LOINC em toda `Observation` (RES-007).
- [ ] **CPF.** Todo paciente do cadastro tem CPF válido? Quem não tem não consegue autorizar (transição T5).
- [ ] **Certificado do cliente.** A terminação TLS repassa o certificado do cliente até a aplicação que valida o token?
- [ ] **Servidor de autorização.** O produto em uso faz PAR, PKCE, `private_key_jwt` e token vinculado a certificado, ou será preciso outro?

## Passos

1. **Rode tudo na sua máquina.** Com Node 22.18 ou mais novo, pnpm 10 e openssl:

   ```sh
   pnpm install
   pnpm conformidade:local
   pnpm jornada
   ```

   `pnpm install` instala as dependências. `pnpm conformidade:local` termina com 128 requisitos aprovados e 4 que pedem conferência humana. `pnpm jornada` mostra a jornada do paciente passo a passo. Esses comandos usam o ambiente sintético completo e as portas padrão.

2. **Avise que vai testar**, pelo contato acima, dizendo quais escopos pretende implementar.

3. **Gere o registro de teste para homologação de resultados.** Substitua os nomes `.example` por DNS reais: o provedor precisa alcançar a hospedagem dos JWKS e do registro, e a suíte precisa alcançar o provedor. `localhost` não atende um laboratório externo.

   ```sh
   node ambiente-local/gerar.ts --saida relatorios/ambiente-homologacao-resultados \
     --host hml.laboratorio.example --host-hospedagem suite.hml.example \
     --endereco-de-escuta 0.0.0.0 \
     --porta-publica 443 --porta-mtls 18444 --porta-hospedagem 19443 \
     --escopos-do-provedor consent.manage,results.read,consent.read
   ```

   O comando grava em `relatorios/ambiente-homologacao-resultados/` o registro assinado, as chaves iniciais, os clientes de teste e `suite.config.json`. Para refazer essa pasta, repita as mesmas opções com `--forcar`. Para um provedor completo, omita `--escopos-do-provedor` na geração e `--perfil resultados` na execução do passo 5.

   O gerador não publica DNS nem abre firewall. Combine o endereço de escuta e o acesso à porta HTTPS da hospedagem, a validação mTLS do provedor e a confiança nas ACs dos dois lados. A AC gerada serve só ao teste; a configuração da suíte precisa confiar no certificado real da homologação. As opções para hospedar os JWKS na suíte ou independentemente estão em [Como um laboratório aponta a suíte para o próprio provedor](servidor-e-suite.md#como-um-laboratório-aponta-a-suíte-para-o-próprio-provedor) e [Configuração](servidor-e-suite.md#configuração). Use somente pacientes e credenciais de teste; não inclua segredos reais nos arquivos ou relatórios.

4. **Prepare a homologação**: os pacientes de teste (um com CPF, outro com CPF diferente, um sem CPF) e, se puder, a interface de controle de teste. A lista completa está em [servidor-e-suite.md](servidor-e-suite.md), seção "Como um laboratório aponta a suíte para o próprio provedor". Adapte `relatorios/ambiente-homologacao-resultados/suite.config.json`: pacientes e laudos de teste do laboratório, certificados confiáveis, hospedagem e controle de teste. Não deixe o controle sintético local apontado como se fosse o do laboratório.

5. **Rode a suíte** contra o seu provedor e guarde o relatório:

   ```sh
   pnpm suite --config relatorios/ambiente-homologacao-resultados/suite.config.json \
     --perfil resultados --relatorio relatorios/homologacao-resultados.json
   ```

   `--somente RES-001,RES-007` roda só os requisitos listados.

6. **Mande o resultado**: o `relatorios/homologacao-resultados.json` e os pontos em que o texto deixou dúvida. Cada ambiguidade encontrada vira um item de [pontos-da-especificacao.md](pontos-da-especificacao.md).

## Limites conhecidos das ferramentas

- **Um host, caminhos fixos.** O gerador descreve um provedor com um host, duas portas e os caminhos do servidor de exemplo (`/fhir/r4`, `/acesso/v0`, `/minha-conta/compartilhamentos`). Outros caminhos ainda exigem adaptar o gerador. Os escopos são selecionados com `--escopos-do-provedor`; sem essa opção, os sete continuam declarados.
- **Cobertura parcial em resultados.** `--perfil resultados` usa a lista explícita acima, sem inferir conformidade a partir dos escopos. A execução completa continua disponível, mas vários testes ainda dependem de escopos ausentes no piloto.
- **Relógio e login.** Sem a interface de controle, os testes que adiantam o relógio ou recarregam o registro terminam como não verificáveis. Login com JavaScript ou segundo fator também pede a interface de controle para concluir a jornada.
- **Efeitos colaterais.** A suíte cria consentimentos, agendamentos e revogações no provedor e, com a interface de controle, adianta o relógio dele. Rode só em homologação.
