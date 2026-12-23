import { TRPCError } from "@trpc/server";

/** Conta ocorrências por chave, em memória, dentro de uma janela de tempo. */
export function criarLimite(maximo: number, janelaMs: number) {
  const registros = new Map<string, { total: number; expira: number }>();

  const buscar = (chave: string) => {
    const registro = registros.get(chave);
    if (registro && registro.expira <= Date.now()) {
      registros.delete(chave);
      return undefined;
    }
    return registro;
  };

  const limite = {
    atingido: (chave: string) => (buscar(chave)?.total ?? 0) >= maximo,
    registrar(chave: string) {
      // Evita que nomes inventados ocupem a memória para sempre
      if (registros.size >= 5000) {
        for (const antiga of registros.keys()) buscar(antiga);
      }
      registros.set(chave, {
        total: (buscar(chave)?.total ?? 0) + 1,
        expira: Date.now() + janelaMs,
      });
    },
    limpar: (chave: string) => void registros.delete(chave),
    /** Confere e conta de uma vez, para pedidos simultâneos não passarem juntos */
    tentar(chave: string) {
      if (limite.atingido(chave)) return false;
      limite.registrar(chave);
      return true;
    },
  };
  return limite;
}

const MINUTO = 60_000;
export const tentativasDeLogin = criarLimite(5, 15 * MINUTO);
export const pedidosDeRecuperacao = criarLimite(3, 60 * MINUTO);

export function contarTentativaDeLogin(chave: string) {
  if (!tentativasDeLogin.tentar(chave)) {
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: "Muitas tentativas falhas. Tente novamente em 15 minutos.",
    });
  }
}
