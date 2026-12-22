export interface Pedido {
  origem: string;
  dias: string;
  texto: string;
}

export const PEDIDO_VAZIO: Pedido = { origem: "", dias: "", texto: "" };
export const TEXTO_MIN = 10;
export const TEXTO_MAX = 3500;

/** Junta os campos do formulário no texto que os agentes recebem. */
export function montarPedido({ origem, dias, texto }: Pedido): string {
  const dados = [
    origem.trim() && `Saindo de: ${origem.trim()}`,
    dias.trim() && `Duração desejada: ${dias.trim()} dias`,
  ].filter(Boolean);
  if (dados.length === 0) return texto.trim();
  return `[Metadados da Viagem]\n${dados.join("\n")}\n\n[Preferências]\n${texto.trim()}`;
}

/** Separa de novo os campos de um pedido salvo. */
export function lerPedido(entrada: string): Pedido {
  const marca = "[Preferências]\n";
  const inicio = entrada.indexOf(marca);
  if (!entrada.startsWith("[Metadados da Viagem]") || inicio < 0) {
    return { ...PEDIDO_VAZIO, texto: entrada };
  }
  const dados = entrada.slice(0, inicio);
  return {
    origem: dados.match(/^Saindo de: (.+)$/m)?.[1] ?? "",
    dias: dados.match(/^Duração desejada: (\d+) dias$/m)?.[1] ?? "",
    texto: entrada.slice(inicio + marca.length),
  };
}
