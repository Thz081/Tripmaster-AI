/** Etapas da geração do roteiro, na ordem em que rodam. */
export const ETAPAS = [
  { id: "orchestrator", nome: "Entendendo o pedido", progresso: 10 },
  { id: "profile", nome: "Perfil", progresso: 25 },
  { id: "destinations", nome: "Destinos", progresso: 40 },
  { id: "transport", nome: "Transporte", progresso: 50 },
  { id: "accommodation", nome: "Hospedagem", progresso: 60 },
  { id: "experiences", nome: "Experiências", progresso: 70 },
  { id: "financial", nome: "Orçamento", progresso: 85 },
  { id: "presentation", nome: "Apresentação", progresso: 95 },
] as const;

export type Etapa = (typeof ETAPAS)[number]["id"];

export function calcularProgresso(etapa: string | null | undefined): number {
  return ETAPAS.find(e => e.id === etapa)?.progresso ?? 0;
}
