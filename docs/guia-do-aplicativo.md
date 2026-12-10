# Um aplicativo local para ler resultados

Este exemplo abre um aplicativo no navegador e conecta uma conta sintética ao laboratório de exemplo. Ele pede apenas `results.read` e `consent.read`. Não consulta catálogo, preços ou horários e não agenda exames.

O checklist de implementação está em [`especificacao/09-versionamento-e-conformidade.md`, seção Receptor](../especificacao/09-versionamento-e-conformidade.md#receptor). Confira também os requisitos de registro e segurança desse capítulo; executar este exemplo não comprova que todos foram atendidos.

## Executar

Na raiz do repositório, com Node 22.18 ou mais recente e as dependências instaladas:

```sh
pnpm install
node exemplos/aplicativo-de-resultados/principal.ts
```

O comando inicia o laboratório, a hospedagem do registro e o aplicativo. Não rode `pnpm demonstracao` antes dele. As portas do ambiente de teste são compartilhadas com a suíte e a jornada, por isso esses processos precisam estar parados. O aplicativo escuta apenas em `127.0.0.1:3000`.

Saída esperada, com um valor aleatório no endereço:

```text
Aplicativo local de resultados pronto.
Certificado da AC local para o navegador: .../ambiente-local/gerado/pki/ca.crt
Primeiro acesso? Confira a seção “Certificado do laboratório local” em docs/guia-do-aplicativo.md.
Abra no navegador: http://127.0.0.1:3000/?entrada=...
Configuração e pacientes sintéticos: .../ambiente-local/gerado/demonstracao.json
Desconecte pelo aplicativo antes de encerrar com Ctrl-C.
Não execute junto com a suíte, a jornada ou outra demonstração.
```

Abra o endereço completo impresso no terminal. A entrada vale uma vez e cria um cookie de sessão, sem tokens OAuth. Depois disso, continue na mesma janela do navegador. Não compartilhe esse endereço.

### Certificado do laboratório local

O aplicativo começa em HTTP no loopback. Ao conectar, o navegador abre `https://localhost:8443` para o login e depois `https://localhost:9443` para o retorno. Os dois certificados são assinados pela autoridade certificadora (AC) gerada nesta cópia do repositório. Se o navegador não reconhecer a AC, pode mostrar “Sua conexão não é particular” nas duas etapas.

No macOS, para usar o Safari com a AC desta demonstração, copie o caminho absoluto impresso depois de `Certificado da AC local para o navegador:`. Em outro terminal, substitua o caminho de exemplo abaixo pelo que copiou. Guarde a impressão digital SHA-256 para identificar o certificado depois. Com a demonstração em execução, confira se os dois serviços usam certificados assinados por essa AC:

```sh
AC="/caminho/impresso/no/terminal/ca.crt"
openssl x509 -in "$AC" -noout -fingerprint -sha256
curl --noproxy '*' --cacert "$AC" -sS -o /dev/null https://localhost:8443/.well-known/oauth-authorization-server &&
curl --noproxy '*' --cacert "$AC" -sS -o /dev/null https://localhost:9443/
```

Se ambos terminarem sem erro TLS, registre a confiança no chaveiro do seu usuário para SSL em `localhost` e reabra o navegador. O macOS pode pedir confirmação. Use apenas o certificado público `ca.crt`. A chave privada `ca.key` deve permanecer na pasta gerada: não a importe nem a compartilhe.

```sh
security add-trusted-cert -r trustRoot -p ssl -s localhost \
  -k "$HOME/Library/Keychains/login.keychain-db" "$AC"
```

**Ao terminar o teste**, retire a confiança antes de gerar outra AC, usando o caminho absoluto do mesmo certificado:

```sh
security remove-trusted-cert "/caminho/impresso/no/terminal/ca.crt"
```

O comando remove a configuração de confiança, mas deixa o certificado no chaveiro. Para concluir a limpeza, abra o chaveiro de início de sessão no **Acesso às Chaves**, confira a impressão digital SHA-256 que guardou e exclua apenas esse certificado.

Se usa um navegador com armazenamento de certificados próprio, importe apenas o `ca.crt` da execução como autoridade em um perfil exclusivo de testes e remova-o ao terminar. Não importe `ca.key`. Se mudar de cópia do repositório ou recriar o ambiente, confira novamente o caminho impresso no terminal.

## Conectar e ler

1. Em **Contas de teste**, escolha `ana` ou `bruno`. Cada conta já vem com um CPF fictício. Para ver laudos na primeira execução, use `ana`.
2. Clique em **Conectar laboratório**. O backend verifica o registro assinado e os metadados, cria o consentimento e faz o PAR com PKCE. O navegador segue para a página do laboratório.
3. Na página do laboratório, a tabela **Pacientes sintéticos disponíveis** já aparece aberta. Use o usuário escolhido e a **Senha de teste** que aparece na mesma linha.
4. Confira o pedido de consentimento e aprove. O retorno HTTPS cadastrado no registro apresenta uma página intermediária que passa os parâmetros para `http://127.0.0.1:3000/retorno`. Se a navegação automática não ocorrer, clique em **Continuar**. Essa página termina a cadeia de redirecionamentos do formulário sem liberar HTTP na política de segurança do laboratório.
5. O receptor confere `state` e `iss`, troca o código e lê o consentimento para comparar o CPF do titular. A tela mostra **Titular conferido** somente depois dessa comparação.
6. Clique em **Ler resultados**. A tela mostra a quantidade de laudos e o JSON FHIR sintético retornado, sem interpretação clínica. Nenhum resultado é salvo em disco pelo aplicativo.

O exemplo reaproveita [o receptor mínimo](../suite-de-conformidade/receptor-minimo/receptor.ts). A busca de resultados desse helper devolve os recursos de busca com `search.mode=match`; os recursos com `search.mode=include`, como as observações incluídas, não aparecem nessa saída. Isso não é um visualizador de laudos completo nem um exemplo de download de PDF.

## Conferir uma conta divergente

Desconecte qualquer vínculo anterior. Escolha `ana` no aplicativo e entre como `bruno` no laboratório. Aprove o consentimento.

O retorno mostra `PATIENT_MISMATCH` e informa que nenhum resultado foi lido. O receptor tenta revogar com esse motivo antes de devolver a falha; ele não mostra o CPF recebido do laboratório. Se a revogação não for confirmada, a página avisa que há uma pendência.

Você também pode recusar na tela do laboratório. Nesse caso o aplicativo não cria vínculo e não lê resultados.

## Desconectar

Volte ao início e clique em **Desconectar**. Os tokens do vínculo são descartados antes do pedido de revogação. Quando o laboratório confirma, a tela mostra:

```text
Desconectado. Tokens descartados e revogação confirmada pelo laboratório.
```

Uma falha no provedor pode deixar a revogação pendente. O receptor faz tentativas limitadas durante o pedido, mas este exemplo não tem trabalhador para retomar a fila depois disso. Manter o processo aberto preserva a pendência em memória; não garante nova tentativa. Confira a revogação no laboratório antes de descartar o ambiente. Após o exercício, use Ctrl-C para fechar os servidores.

## O que falta para um aplicativo real

Os tokens, o vínculo, as jornadas e a fila de revogação existem apenas em memória. Encerrar o processo não revoga automaticamente um consentimento e perde as pendências. Abandonar o navegador durante a autorização também pode deixar um consentimento aberto no ambiente sintético.

Há uma única sessão local. O endereço de entrada, o cookie `HttpOnly`, os formulários com proteção CSRF e a checagem de `Host` reduzem acessos involuntários de outras páginas, mas não protegem contra outros processos da máquina ou alguém com acesso ao terminal. O HTTP de retorno é exclusivo do loopback deste exercício; o endereço HTTPS registrado continua sendo o da hospedagem local.

Para produção, será necessário autenticar a conta do paciente, proteger e persistir credenciais, controlar sessões e a validade das jornadas, atualizar o registro com continuidade de confiança e recuperar revogações pendentes após reinícios. O receptor mínimo cobre apenas parte dos requisitos e não é evidência de conformidade de um aplicativo. O laboratório também usa somente dados e credenciais de teste.

Os arquivos do exemplo estão em [exemplos/aplicativo-de-resultados](../exemplos/aplicativo-de-resultados/). O ponto de entrada inicia os processos locais; `configuracao.ts` verifica o registro e prepara o receptor; `aplicativo.ts` cuida da sessão HTTP e do retorno pelo navegador.
