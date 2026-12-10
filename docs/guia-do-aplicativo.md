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
Abra no navegador: http://127.0.0.1:3000/?entrada=...
Configuração e pacientes sintéticos: .../ambiente-local/gerado/demonstracao.json
Desconecte pelo aplicativo antes de encerrar com Ctrl-C.
Não execute junto com a suíte, a jornada ou outra demonstração.
```

Abra o endereço completo impresso no terminal. A entrada vale uma vez e cria um cookie de sessão, sem tokens OAuth. Depois disso, continue na mesma janela do navegador. Não compartilhe esse endereço.

O arquivo indicado na saída contém os usuários, senhas e CPFs sintéticos em `pacientes`, além do caminho `ca_confiavel`. Para as páginas HTTPS do laboratório e da hospedagem, use um perfil de navegador dedicado a testes que confie nessa AC local. Não desative a validação TLS do Node e não use a AC de teste em produção. Uma falha de certificado no navegador pode impedir o retorno, mesmo quando o backend já conseguiu verificar o registro.

## Conectar e ler

1. No arquivo `demonstracao.json`, escolha um paciente. Informe o CPF dele no aplicativo. Esse campo simula o CPF de uma conta que um aplicativo real já teria autenticado; não implementa login.
2. Clique em **Conectar laboratório**. O backend verifica o registro assinado e os metadados, cria o consentimento e faz o PAR com PKCE. O navegador segue para a página do laboratório.
3. Entre com o usuário e a senha sintéticos desse mesmo paciente. A senha é digitada no laboratório, nunca no aplicativo.
4. Confira o pedido de consentimento e aprove. O retorno HTTPS cadastrado no registro apresenta uma página intermediária que passa os parâmetros para `http://127.0.0.1:3000/retorno`. Se a navegação automática não ocorrer, clique em **Continuar**. Essa página termina a cadeia de redirecionamentos do formulário sem liberar HTTP na política de segurança do laboratório.
5. O receptor confere `state` e `iss`, troca o código e lê o consentimento para comparar o CPF do titular. A tela mostra **Titular conferido** somente depois dessa comparação.
6. Clique em **Ler resultados**. A tela mostra a quantidade de laudos e o JSON FHIR sintético retornado, sem interpretação clínica. Nenhum resultado é salvo em disco pelo aplicativo.

O exemplo reaproveita [o receptor mínimo](../suite-de-conformidade/receptor-minimo/receptor.ts). A busca de resultados desse helper devolve os recursos de busca com `search.mode=match`; os recursos com `search.mode=include`, como as observações incluídas, não aparecem nessa saída. Isso não é um visualizador de laudos completo nem um exemplo de download de PDF.

## Conferir uma conta divergente

Desconecte qualquer vínculo anterior. Informe no aplicativo o CPF de um dos pacientes e entre no laboratório com o usuário do outro. Aprove o consentimento.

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
