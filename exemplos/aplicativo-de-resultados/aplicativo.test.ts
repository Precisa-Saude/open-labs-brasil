import { afterEach, describe, expect, it, vi } from 'vitest';

import { iniciarAplicativo } from './aplicativo.ts';

const criarReceptor = () => ({
  conexaoEmAndamento: vi.fn().mockReturnValue(true),
  metadados: { authorization_endpoint: 'https://localhost:8443/authorize' },
  concluirConexao: vi.fn(),
  iniciarConexao: vi.fn().mockResolvedValue({
    state: 'teste',
    urlDeAutorizacao: 'https://localhost:8443/authorize?request_uri=teste',
  }),
  resultados: vi.fn().mockResolvedValue([{ resourceType: 'DiagnosticReport', id: '<sintético>' }]),
  revogacoesPendentes: [],
  revogar: vi.fn().mockResolvedValue('revogado'),
});

const fechar: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(fechar.splice(0).map((f) => f()));
});

async function abrir(receptor = criarReceptor()) {
  const app = await iniciarAplicativo(
    receptor,
    [
      { cpf: '52998224725', usuario: 'ana' },
      { cpf: '11144477735', usuario: 'bruno' },
    ],
    0,
  );
  fechar.push(app.fechar);
  const origem = new URL(app.url).origin;
  const entrada = await fetch(app.url, { redirect: 'manual' });
  const cookie = entrada.headers.get('set-cookie')!.split(';')[0]!;
  const pedir = (caminho: string, options: RequestInit = {}) =>
    fetch(`${origem}${caminho}`, {
      ...options,
      headers: { cookie, ...options.headers },
      redirect: 'manual',
    });
  const inicio = await (await pedir('/')).text();
  const csrf = /name="csrf" value="([^"]+)"/.exec(inicio)![1]!;
  const post = (caminho: string, campos: Record<string, string> = {}) =>
    pedir(caminho, {
      body: new URLSearchParams({ csrf, ...campos }),
      headers: { 'content-type': 'application/x-www-form-urlencoded', origin: origem },
      method: 'POST',
    });
  return { app, cookie, origem, pedir, post, receptor };
}

describe('aplicativo local de resultados', () => {
  it('mostra as duas contas fictícias antes da conexão e permite escolher Bruno', async () => {
    const { pedir, post, receptor } = await abrir();
    const tela = await (await pedir('/')).text();
    expect(tela).toContain('Cadastro de Pessoas Físicas');
    expect(tela).toContain('ana');
    expect(tela).toContain('bruno');
    expect((await post('/conectar', { cpf: '11144477735' })).status).toBe(303);
    expect(receptor.iniciarConexao.mock.calls[0]?.[0]).toBe('11144477735');
  });
  it('exige a entrada de uso único e protege os formulários contra outras origens', async () => {
    const { app, origem, pedir, receptor } = await abrir();
    expect((await fetch(origem)).status).toBe(403);
    expect((await fetch(app.url)).status).toBe(403);
    expect(
      (
        await pedir('/conectar', {
          body: new URLSearchParams({ cpf: '52998224725' }),
          headers: {
            'content-type': 'application/x-www-form-urlencoded',
            origin: 'https://outro.test',
          },
          method: 'POST',
        })
      ).status,
    ).toBe(403);
    expect(receptor.iniciarConexao).not.toHaveBeenCalled();
  });

  it('só lê depois de conferir o titular, solicita apenas resultados e desconecta', async () => {
    const { pedir, post, receptor } = await abrir();
    expect((await post('/resultados')).status).toBe(409);
    expect((await post('/conectar', { cpf: '123' })).status).toBe(400);
    const inicio = await post('/conectar', { cpf: '529.982.247-25' });
    expect(inicio.status).toBe(303);
    expect(receptor.iniciarConexao).toHaveBeenCalledWith(
      '52998224725',
      ['results.read', 'consent.read'],
      expect.any(String),
    );
    expect((await post('/resultados')).status).toBe(409);
    const vinculo = { acessoExpiraEm: 0, consentId: 'teste', pacienteFhirId: 'paciente' };
    receptor.concluirConexao.mockResolvedValue({ ok: true, vinculo });
    await pedir('/retorno?state=teste&iss=teste&code=teste');
    expect(receptor.concluirConexao).toHaveBeenCalledWith(
      expect.stringContaining('/retorno?state=teste&iss=teste&code=teste'),
    );
    const resultados = await post('/resultados');
    expect(resultados.headers.get('cache-control')).toBe('no-store');
    expect(await resultados.text()).toContain('&#60;sintético&#62;');
    expect(receptor.resultados).toHaveBeenCalledWith(vinculo);
    await post('/desconectar');
    expect(receptor.revogar).toHaveBeenCalledWith(vinculo);
    expect(await (await pedir('/')).text()).toContain('revogação confirmada');
    expect((await post('/resultados')).status).toBe(409);
  });

  it('não lê resultados nem mostra o CPF recebido quando há divergência', async () => {
    const { pedir, post, receptor } = await abrir();
    await post('/conectar', { cpf: '52998224725' });
    receptor.concluirConexao.mockResolvedValue({
      detalhe: 'não deve aparecer',
      motivo: 'PATIENT_MISMATCH',
      ok: false,
    });
    await pedir('/retorno?state=teste');
    const tela = await (await pedir('/')).text();
    expect(tela).toContain('PATIENT_MISMATCH');
    expect(tela).not.toContain('não deve aparecer');
    expect((await post('/resultados')).status).toBe(409);
    expect(receptor.resultados).not.toHaveBeenCalled();
  });

  it('preserva a jornada para um retorno legítimo após resposta inválida', async () => {
    const { pedir, post, receptor } = await abrir();
    await post('/conectar', { cpf: '52998224725' });
    receptor.concluirConexao.mockResolvedValue({ motivo: 'RESPOSTA_INVALIDA', ok: false });
    await pedir('/retorno?state=incorreto');
    expect(await (await pedir('/')).text()).toContain('Conclua ou recuse');
    receptor.concluirConexao.mockResolvedValue({ motivo: 'RECUSADO_PELO_PACIENTE', ok: false });
    await pedir('/retorno?state=correto');
    expect(await (await pedir('/')).text()).toContain('Conectar laboratório');
  });

  it('avisa sobre revogação pendente sem permitir novas leituras', async () => {
    const { pedir, post, receptor } = await abrir();
    await post('/conectar', { cpf: '52998224725' });
    receptor.concluirConexao.mockResolvedValue({
      ok: true,
      vinculo: { acessoExpiraEm: 0, consentId: 'teste', pacienteFhirId: 'paciente' },
    });
    await pedir('/retorno?state=teste');
    receptor.revogar.mockResolvedValue('pendente');
    await post('/desconectar');
    expect(await (await pedir('/')).text()).toContain('Revogação pendente');
    expect((await post('/resultados')).status).toBe(409);
    expect(receptor.resultados).not.toHaveBeenCalled();
  });

  it('permite reconectar quando uma resposta inválida já consumiu a jornada', async () => {
    const { pedir, post, receptor } = await abrir();
    await post('/conectar', { cpf: '52998224725' });
    receptor.conexaoEmAndamento.mockReturnValue(false);
    receptor.concluirConexao.mockResolvedValue({ motivo: 'RESPOSTA_INVALIDA', ok: false });
    await pedir('/retorno?state=teste');
    expect(await (await pedir('/')).text()).toContain('Conectar laboratório');
    expect((await post('/conectar', { cpf: '52998224725' })).status).toBe(303);
  });

  it('libera a interface após falha de transporte que consumiu a jornada', async () => {
    const { pedir, post, receptor } = await abrir();
    await post('/conectar', { cpf: '52998224725' });
    receptor.conexaoEmAndamento.mockReturnValue(false);
    receptor.concluirConexao.mockRejectedValue(new Error('transporte indisponível'));
    expect((await pedir('/retorno?state=teste')).status).toBe(502);
    expect(await (await pedir('/')).text()).toContain('Conectar laboratório');
    expect(receptor.resultados).not.toHaveBeenCalled();
  });
});
