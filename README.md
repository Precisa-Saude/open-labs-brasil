# Open Labs Brasil

**Rascunho 0.2.2, em piloto com dados sintéticos.** O paciente escolhe um aplicativo para consultar preços, agendar exames ou receber resultados. Para agendar ou ler laudos, ele entra na página do laboratório e autoriza o acesso. **A senha fica no laboratório.**

[Como funciona](#como-o-paciente-conecta-o-aplicativo) · [Começo rápido](#começo-rápido) · [Guia do aplicativo](docs/guia-do-aplicativo.md) · [Piloto no laboratório](docs/roteiro-do-piloto.md) · [Especificação](especificacao/00-indice.md)

## Como o paciente conecta o aplicativo

<img src="docs/imagens/conexao-do-paciente.svg" alt="O paciente escolhe o aplicativo e autoriza no laboratório, onde a senha permanece. Aplicativo e laboratório conectam-se diretamente por mTLS, sem central. O aplicativo confere o titular antes de receber resultados." width="320">

O aplicativo abre a página do laboratório no navegador do sistema. Depois da autorização, seu backend confere se o CPF de quem autorizou é o de quem iniciou a conexão. Só então busca os resultados liberados para o registro do próprio paciente. CPF diferente provoca a revogação, sem ler resultados.

O paciente pode revogar no aplicativo ou no laboratório. Se a comunicação de revogação falhar, o aplicativo já interrompe o acesso e mostra a pendência. Experimente a jornada com dados sintéticos no [guia do aplicativo](docs/guia-do-aplicativo.md).

## Começo rápido

Requisitos: Node 22.18 ou mais novo, pnpm 10 e `openssl`.

```sh
git clone https://github.com/Precisa-Saude/open-labs-brasil.git
cd open-labs-brasil
pnpm install
pnpm conformidade:local
```

`pnpm conformidade:local` gera o ambiente de teste quando necessário, sobe o servidor de exemplo e executa a suíte completa. Ao terminar, encerra o servidor. Usa as portas 8443, 8444, 8445 e 9443; não execute outros testes ou demonstrações ao mesmo tempo.

| Quero experimentar                                           | Próximo passo                                                                                                 |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| Conectar meu aplicativo e ler resultados                     | [Guia do aplicativo](docs/guia-do-aplicativo.md)                                                              |
| Ver uma jornada automatizada com o receptor mínimo           | `pnpm jornada`                                                                                                |
| Manter o laboratório simulado disponível para meu aplicativo | `pnpm demonstracao`, em uma execução separada; instruções no [guia das ferramentas](docs/servidor-e-suite.md) |
| Integrar o laboratório em homologação                        | [Roteiro do piloto](docs/roteiro-do-piloto.md)                                                                |
| Contribuir e executar as verificações                        | [CONTRIBUTING.md](CONTRIBUTING.md)                                                                            |

### Ferramentas e cobertura

O servidor de exemplo implementa o lado do provedor da especificação 0.2.2, com dados sintéticos. O relatório de cobertura de 2026-11-17 registra 128 requisitos aprovados, nenhum reprovado e quatro não verificáveis automaticamente, de 132 requisitos de provedor do capítulo 9. O receptor mínimo exercita a jornada; não é um aplicativo pronto para produção nem uma certificação de receptores.

Como um laboratório roda a suíte contra o próprio ambiente de homologação está em [docs/servidor-e-suite.md](docs/servidor-e-suite.md). A cobertura de cada requisito está em [docs/cobertura-de-requisitos.md](docs/cobertura-de-requisitos.md).

## Resultados e acesso sem dados de paciente

| Acesso                                       | Autorização                                                                                        | O que o aplicativo recebe                                                                                      |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Catálogo, preços, unidades e horários livres | Token de provedor, via `client_credentials`, para um receptor registrado e aceito pelo laboratório | Dados dos serviços do laboratório, sem login ou consentimento do paciente                                      |
| Resultados, com `results.read`               | Consentimento autorizado pelo paciente no laboratório, token de paciente e conferência do titular  | Laudos e observações já liberados ao próprio paciente, respeitando o período do consentimento quando informado |

`consent.manage` permite ao receptor administrar os consentimentos que criou, com token de provedor. Não dá acesso ao CPF nem aos resultados. Agendamento (`appointment.write`) e registros de consentimento (`consent.read`) também exigem autorização do paciente. Veja os [escopos](especificacao/03-escopos.md).

<details>
<summary>Sequência técnica da conexão para leitura de resultados</summary>

Os endereços vêm do registro de participantes verificado e dos metadados OAuth do laboratório. O backend guarda o CPF informado no aplicativo e não o envia ao laboratório. As chamadas entre backends abaixo usam mTLS; PAR e token usam autenticação `private_key_jwt`.

```mermaid
sequenceDiagram
    actor P as Paciente no navegador
    participant R as Backend do aplicativo
    participant L as Laboratório
    R->>L: Token client_credentials, somente consent.manage
    R->>L: POST consents (results.read, finalidade, validade)
    L-->>R: consent_id
    R->>L: PAR com state e PKCE S256
    L-->>R: request_uri
    R->>P: Abre autorização no navegador do sistema
    P->>L: Login e aprovação na página do laboratório
    Note over P,L: A senha fica no laboratório
    L-->>P: Retorno com code, state e iss, sem dados do paciente
    P->>R: Entrega code, state e iss
    R->>R: Valida state e iss
    R->>L: Troca code com code_verifier por tokens
    R->>L: GET consents/ID com token de paciente
    L-->>R: patient.cpf e patient.fhir_id
    alt CPF igual ao informado no aplicativo
        R->>L: GET DiagnosticReport?patient=ID e resultados incluídos
        L-->>R: Laudos e observações liberados ao paciente
        R->>R: Grava no registro do próprio paciente
    else CPF diferente ou conferência impossível
        R->>R: Não acessa FHIR e descarta tokens
        R->>L: Revoga com token de provedor consent.manage
    end
```

Na divergência de CPF, a razão de revogação é `PATIENT_MISMATCH`. Se não foi possível conferir o titular, é `RECEIVER_TERMINATION`. A sequência completa, incluindo renovação de tokens e revogação pelos dois lados, está nos [fluxos da especificação](especificacao/02-fluxos.md).

</details>

## Situação

**Rascunho, em fase de piloto.** Versão 0.2.2 da especificação, de 2026-11-17. O histórico está em [CHANGELOG.md](CHANGELOG.md).

- Há ferramentas locais com dados sintéticos, mas nenhuma implementação foi testada contra um laboratório real. O servidor de exemplo e a suíte não são evidência de integração em produção.
- Enquanto a versão começar com 0, qualquer mudança pode quebrar a anterior.
- Os perfis FHIR referenciados ficam em outro repositório, o do guia de implementação, e ainda podem mudar.
- O repositório é público. Dúvidas e resultados de teste entram por issue, e falhas de segurança, em privado, pelos canais do [SECURITY.md](SECURITY.md).
- Um laboratório que quer experimentar em homologação começa pelo [roteiro do piloto](docs/roteiro-do-piloto.md).

## Em uma página

| Aspecto                       | Escolha                                                                                                                                                                                   |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Modelo de consentimento       | O do Open Finance Brasil: consentimento como recurso, criado pelo aplicativo, autorizado pelo paciente no laboratório, com escopos, validade de até 12 meses e revogação pelos dois lados |
| Perfil de segurança           | FAPI 2.0 Security Profile: código de autorização com PAR e PKCE, cliente autenticado por `private_key_jwt`, tokens vinculados a certificado por mTLS                                      |
| Dados                         | Recursos FHIR R4, com perfis publicados em guia de implementação separado                                                                                                                 |
| Quem participa                | Laboratórios (provedores de dados) e aplicativos voltados ao paciente (receptores). Operadoras de planos de saúde e outras fontes pagadoras não são receptores elegíveis                  |
| Registro de participantes     | No piloto, um arquivo JSON assinado neste repositório                                                                                                                                     |
| Sem consentimento do paciente | Catálogo, unidades e agenda (`catalog.read`, `locations.read`, `schedule.read`)                                                                                                           |
| Com consentimento do paciente | Agendamento, resultados e registros de consentimento (`appointment.write`, `results.read`, `consent.read`)                                                                                |
| Fora da versão 1              | Coleta domiciliar, pagamento dentro do protocolo, notificações, exames de imagem                                                                                                          |

## Como o repositório está organizado

```
README.md               este arquivo
GOVERNANCE.md           quem decide mudanças hoje e como isso se transfere
CHANGELOG.md            o que mudou em cada versão da especificação
SECURITY.md             como relatar uma falha de segurança, em privado
CONTRIBUTING.md         que tipo de mudança entra como, e como rodar as verificações
CONVENTIONS.md          commits, estilo de código e testes
AGENTS.md, CLAUDE.md    instruções para agentes de código (em inglês)
LICENSE                 Apache License 2.0 (código)
LICENSE-spec            Creative Commons Atribuição 4.0 Internacional (texto)
especificacao/          a especificação
  00-indice.md          por onde começar
  01 a 09               capítulos
  registro/             schema e exemplo do registro de participantes
docs/
  FONTES.md             todas as fontes consultadas, com URL e data de acesso
  NOTAS-DE-REVISAO.md   decisões tomadas, pendências e itens não verificados
  servidor-e-suite.md   como rodar o servidor de exemplo e a suíte de conformidade
  guia-do-aplicativo.md como conectar um aplicativo e experimentar a leitura de resultados
  cobertura-de-requisitos.md  requisito, teste e situação, gerado pela suíte
  pontos-da-especificacao.md  ambiguidades encontradas na implementação
  apresentacao-para-laboratorios.md (e .pdf)
                        duas páginas para engenharia e segurança de laboratórios
  roteiro-do-piloto.md  como um laboratório experimenta em homologação
servidor-de-exemplo/    provedor de dados simulado, com dados sintéticos (código)
suite-de-conformidade/  suíte de conformidade do provedor e receptor mínimo (código)
ambiente-local/         PKI de teste e registro local assinado (código)
comum/                  código usado pelos três acima
ferramentas/            conferência de links e tabela de cobertura (código)
Dockerfile              imagem do servidor de exemplo, para uso local
site/                   página de apresentação do protocolo (pnpm site)
```

Comece por [especificacao/00-indice.md](especificacao/00-indice.md). Quem vai avaliar o custo de implementar em um laboratório encontra ali uma lista do que precisa ser construído.

| Capítulo                                                 | Conteúdo                                                           |
| -------------------------------------------------------- | ------------------------------------------------------------------ |
| [01](especificacao/01-visao-geral-e-papeis.md)           | Visão geral, papéis, relação com o Open Finance Brasil, base legal |
| [02](especificacao/02-fluxos.md)                         | Fluxos, com diagramas de sequência                                 |
| [03](especificacao/03-escopos.md)                        | Escopos                                                            |
| [04](especificacao/04-ciclo-de-vida-do-consentimento.md) | Ciclo de vida do consentimento                                     |
| [05](especificacao/05-api.md)                            | Superfície da API                                                  |
| [06](especificacao/06-erros.md)                          | Erros                                                              |
| [07](especificacao/07-perfil-de-seguranca.md)            | Perfil de segurança                                                |
| [08](especificacao/08-registro-de-participantes.md)      | Registro de participantes                                          |
| [09](especificacao/09-versionamento-e-conformidade.md)   | Versionamento e conformidade                                       |

## Governança

O mantenedor atual é a Precisa Saúde. O nome do protocolo e os identificadores não carregam o nome de nenhuma empresa, e [GOVERNANCE.md](GOVERNANCE.md) descreve como o controle de mudanças passa a um comitê de implementadores e, depois, a uma entidade de padronização.

## Licenças

Duas licenças, conforme o tipo de conteúdo:

| Conteúdo                                                                                                                                                                                                                                                                                              | Licença                                                   | Arquivo                      |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ---------------------------- |
| **Texto da especificação e documentação**: tudo em `especificacao/*.md`, `docs/`, `README.md`, `GOVERNANCE.md`, incluindo os diagramas                                                                                                                                                                | Creative Commons Atribuição 4.0 Internacional (CC BY 4.0) | [LICENSE-spec](LICENSE-spec) |
| **Código e artefatos legíveis por máquina**: `especificacao/registro/` (schema e exemplos), `servidor-de-exemplo/`, `suite-de-conformidade/`, `ambiente-local/`, `comum/`, `ferramentas/`, `Dockerfile` e qualquer outra ferramenta, biblioteca ou suíte de conformidade que venha a ser acrescentada | Apache License 2.0                                        | [LICENSE](LICENSE)           |

Trechos de código e exemplos JSON embutidos no texto da especificação podem ser usados sob a Apache License 2.0.

Os arquivos de licença trazem o texto oficial em inglês, sem alteração. As contribuições são licenciadas nos mesmos termos ([GOVERNANCE.md](GOVERNANCE.md), seção 11).
