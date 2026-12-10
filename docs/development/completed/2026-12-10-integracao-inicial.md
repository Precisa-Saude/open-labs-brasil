# Integração inicial com o Open Labs Brasil

## Objetivo

Mostrar como o paciente conecta um aplicativo ao laboratório e permitir que as duas equipes experimentem a leitura de resultados em homologação.

## Critérios de aceite

- O README mostra onde o paciente autoriza, quem recebe os resultados e como revogar. A figura funciona em tela estreita e nos dois temas.
- Um exemplo executável usa os dados sintéticos, confere o titular antes de ler resultados e encerra a conexão. O guia explica o retorno pelo navegador, o caso de divergência e as limitações do receptor.
- O laboratório consegue gerar um registro com os escopos do piloto de resultados e executar verificações pertinentes sem editar os fontes. A execução completa continua disponível.
- Os comandos documentados funcionam com as dependências do projeto. A revisão confere os links, o desenho e a saída dos exemplos, além de rodar `pnpm verificar`.

## Verificação em 10 de dezembro de 2026

- A prévia Markdown do GitHub preservou a figura e o bloco Mermaid. A figura foi conferida no Chromium com 320 pixels de largura nos temas claro e escuro.
- No Chromium, uma conta sintética autorizou, leu laudos e desconectou. Ao repetir o fluxo com titulares diferentes, o exemplo informou `PATIENT_MISMATCH`.
- No perfil de resultados, com o registro restrito aos três escopos e portas alternativas, 59 verificações passaram e três exigiram inspeção. No perfil completo, 128 passaram e quatro não foram verificáveis automaticamente. Nenhuma falhou.
- Os 165 testes passaram, assim como lint, formatação, tipos, compilação do site e conferência dos links. Os testes usaram somente os serviços locais.
