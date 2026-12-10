# Contas de teste no aplicativo de resultados

Quem abre a demonstração precisa conseguir escolher um paciente sem fornecer dados pessoais nem consultar um arquivo. A primeira página deve listar as contas configuradas, explicar o papel do CPF e orientar o login no laboratório. O teste HTTP do aplicativo cobre a seleção. O fluxo de autorização do protocolo permanece o mesmo.

Na tela de login do laboratório, a tabela começa aberta e mostra a senha de teste ao lado de cada usuário. O terminal identifica a AC desta execução, e o guia explica como configurar e retirar a confiança no macOS.

Verificação: os testes HTTP do aplicativo e o teste da tabela passaram, junto com lint, tipos e links. As duas portas HTTPS da demonstração responderam usando `ca.crt` para validar o certificado, sem alterar o chaveiro.
