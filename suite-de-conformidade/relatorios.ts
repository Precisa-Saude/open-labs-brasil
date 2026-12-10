import { resolve } from 'node:path';

export const RELATORIO_COMPLETO = 'relatorios/conformidade-servidor-de-exemplo.json';
export const RELATORIO_PARCIAL = 'relatorios/conformidade-servidor-de-exemplo-parcial.json';

export function protegerRelatorioCompleto(caminho: string | undefined, parcial: boolean): void {
  if (parcial && caminho && resolve(caminho) === resolve(RELATORIO_COMPLETO))
    throw new Error(
      'Uma execução parcial não pode sobrescrever o relatório completo usado pela cobertura. Escolha outro --relatorio.',
    );
}

export function caminhoDoRelatorioLocal(parcial: boolean, caminho?: string): string {
  const destino = caminho ?? (parcial ? RELATORIO_PARCIAL : RELATORIO_COMPLETO);
  protegerRelatorioCompleto(destino, parcial);
  return destino;
}
