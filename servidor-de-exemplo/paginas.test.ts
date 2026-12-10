import { expect, it } from 'vitest';

import { PACIENTES, SENHA_DE_TESTE } from './dados.ts';
import { escaparHtml } from './http.ts';
import { paginaDeLogin } from './paginas.ts';

it('mostra o usuário e a senha de cada paciente na tabela aberta do laboratório', () => {
  const html = paginaDeLogin('/login', {});
  expect(html).toMatch(/<details\b[^>]*\bopen\b[^>]*>/);
  const resumo = html.match(/<summary\b[^>]*>(.*?)<\/summary>/s)?.[1];
  expect(resumo).toBeDefined();
  expect(resumo).not.toContain(escaparHtml(SENHA_DE_TESTE));
  const linhas = [...html.matchAll(/<tr\b[^>]*>(.*?)<\/tr>/gs)].map(([, linha]) =>
    [...linha!.matchAll(/<t[hd]\b[^>]*>(.*?)<\/t[hd]>/gs)].map(([, celula]) =>
      celula!.replace(/<[^>]+>/g, '').trim(),
    ),
  );
  const cabecalho = linhas.shift()!;
  const usuarioCol = cabecalho.indexOf('Usuário');
  const senhaCol = cabecalho.indexOf('Senha de teste');
  expect([usuarioCol, senhaCol]).not.toContain(-1);
  for (const { usuario } of PACIENTES) {
    const linha = linhas.find((l) => l[usuarioCol] === escaparHtml(usuario));
    expect(linha?.[senhaCol]).toBe(escaparHtml(SENHA_DE_TESTE));
  }
});
