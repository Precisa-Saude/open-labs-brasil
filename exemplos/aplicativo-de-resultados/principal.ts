import { iniciarDemonstracao } from '../../ambiente-local/demonstracao.ts';
import { iniciarAplicativo } from './aplicativo.ts';
import { prepararReceptor } from './configuracao.ts';

const demonstracao = await iniciarDemonstracao({
  nome: 'Aplicativo local de resultados',
  retornoPara: 'http://127.0.0.1:3000/retorno',
});
try {
  const receptor = await prepararReceptor(demonstracao.configuracao);
  const aplicativo = await iniciarAplicativo(receptor);
  process.stdout.write(
    [
      'Aplicativo local de resultados pronto.',
      `Abra no navegador: ${aplicativo.url}`,
      `Configuração e pacientes sintéticos: ${demonstracao.configuracao}`,
      'Desconecte pelo aplicativo antes de encerrar com Ctrl-C.',
      'Não execute junto com a suíte, a jornada ou outra demonstração.',
      '',
    ].join('\n'),
  );
  let encerrando = false;
  const encerrar = async () => {
    if (encerrando) return;
    encerrando = true;
    await aplicativo.fechar();
    await demonstracao.fechar();
  };
  process.once('SIGINT', () => void encerrar());
  process.once('SIGTERM', () => void encerrar());
} catch (erro) {
  await demonstracao.fechar();
  throw erro;
}
