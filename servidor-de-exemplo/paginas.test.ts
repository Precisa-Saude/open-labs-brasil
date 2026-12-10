import { expect, it } from 'vitest';

import { PACIENTES, SENHA_DE_TESTE } from './dados.ts';
import { paginaDeLogin } from './paginas.ts';

it('mostra o usuário e a senha de cada paciente na tabela aberta do laboratório', () => {
  const html = paginaDeLogin('/login', {});
  expect(html).toContain('<details open>');
  expect(html).toContain('<th>Senha de teste</th>');
  for (const { usuario } of PACIENTES) {
    expect(html).toContain(
      `<tr><td><code>${usuario}</code></td><td><code>${SENHA_DE_TESTE}</code>`,
    );
  }
});
