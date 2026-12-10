import { TODOS_OS_TESTES } from './requisitos/index.ts';
import type { Teste } from './requisitos/tipos.ts';

export type PerfilDaSuite = 'completo' | 'resultados';

// Lista explícita: vários testes de segurança e API usam catálogo como controle
// positivo. Não entram neste recorte até terem um cenário próprio de resultados.
export const IDS_DO_PILOTO_DE_RESULTADOS = [
  'SEG-001',
  'SEG-002',
  'SEG-008',
  'AUT-001',
  'AUT-002',
  'AUT-003',
  'AUT-004',
  'AUT-005',
  'AUT-006',
  'AUT-007',
  'AUT-012',
  'AUT-013',
  'AUT-014',
  'AUT-015',
  'AUT-017',
  'AUT-018',
  'AUT-020',
  'AUT-024',
  'AUT-025',
  'AUT-026',
  'AUT-027',
  ...Array.from({ length: 26 }, (_, i) => `CNS-${String(i + 1).padStart(3, '0')}`),
  'API-005',
  'API-011',
  ...Array.from({ length: 9 }, (_, i) => `RES-${String(i + 1).padStart(3, '0')}`),
  'ERR-001',
  'ERR-004',
  'ERR-006',
  'ERR-007',
];

export function lerPerfil(valor = 'completo'): PerfilDaSuite {
  if (valor !== 'completo' && valor !== 'resultados')
    throw new Error(`Perfil desconhecido: ${valor}. Use completo ou resultados.`);
  return valor;
}

export function selecionarTestes(perfil: PerfilDaSuite, somente: string[] = []): Teste[] {
  const permitidos = new Set(IDS_DO_PILOTO_DE_RESULTADOS);
  const candidatos = TODOS_OS_TESTES.filter((t) => perfil === 'completo' || permitidos.has(t.id));
  const ids = new Set(candidatos.map((t) => t.id));
  for (const id of somente)
    if (!ids.has(id)) throw new Error(`Requisito desconhecido ou fora do perfil ${perfil}: ${id}`);
  return candidatos.filter((t) => somente.length === 0 || somente.includes(t.id));
}
