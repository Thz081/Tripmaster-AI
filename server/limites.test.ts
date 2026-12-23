import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { criarLimite } from "./limites";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("bloqueia no limite e libera depois da janela", () => {
  const limite = criarLimite(3, 1000);
  for (let i = 0; i < 3; i++) {
    expect(limite.atingido("ana")).toBe(false);
    limite.registrar("ana");
  }
  expect(limite.atingido("ana")).toBe(true);
  expect(limite.atingido("bia")).toBe(false);
  vi.advanceTimersByTime(1001);
  expect(limite.atingido("ana")).toBe(false);
});

it("zera a contagem quando a pessoa acerta", () => {
  const limite = criarLimite(1, 1000);
  limite.registrar("ana");
  limite.limpar("ana");
  expect(limite.atingido("ana")).toBe(false);
});

it("confere e conta de uma vez", () => {
  const limite = criarLimite(2, 1000);
  expect(["ana", "ana", "ana"].map(limite.tentar)).toEqual([true, true, false]);
});
