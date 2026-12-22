import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { z } from "zod";
import { ENV } from "../_core/env";
import { invokeLLM } from "../_core/llm";
import { runAgent } from "./base";

vi.mock("../_core/llm", () => ({ invokeLLM: vi.fn() }));

const ia = vi.mocked(invokeLLM);
const responde = (content: string) => ({ choices: [{ message: { content } }] });
const schema = z.record(z.string(), z.any());
const chaves = ENV.groqApiKeys;

beforeEach(() => {
  ia.mockReset();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  ENV.groqApiKeys = chaves;
  vi.restoreAllMocks();
});

it("extrai o JSON mesmo com texto em volta", async () => {
  ia.mockResolvedValue(responde('Aqui está:\n```json\n{"days": 5}\n```'));
  await expect(runAgent("profile", "Recife", "", schema)).resolves.toEqual({
    days: 5,
  });
});

it("avisa a IA quando o JSON veio cortado", async () => {
  ia.mockResolvedValueOnce(responde('{"days": '));
  ia.mockResolvedValueOnce(responde('{"days": 3}'));
  await runAgent("profile", "Recife", "", schema);
  expect(ia.mock.calls[0][0].messages[1].content).not.toContain("ATENÇÃO");
  expect(ia.mock.calls[1][0].messages[1].content).toContain("ATENÇÃO");
});

it("continua no mesmo provedor quando não há chave da Groq", async () => {
  ENV.groqApiKeys = [];
  ia.mockRejectedValue(new Error("gemini respondeu 503"));
  await expect(runAgent("orchestrator", "Recife")).rejects.toMatchObject({
    cause: { message: "gemini respondeu 503" },
  });
  expect(ia.mock.calls.map(c => c[0].providerOverride)).toEqual([
    undefined,
    undefined,
    undefined,
  ]);
});

it("passa para a Groq depois da primeira falha", async () => {
  ENV.groqApiKeys = ["teste"];
  ia.mockRejectedValueOnce(new Error("503"));
  ia.mockResolvedValueOnce(responde("ok"));
  await runAgent("orchestrator", "Recife");
  expect(ia.mock.calls[1][0].providerOverride).toBe("groq");
});
