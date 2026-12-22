import { afterEach, expect, it, vi } from "vitest";
import { invokeLLM } from "./llm";

vi.mock("./env", () => ({
  ENV: {
    llmProvider: "gemini",
    geminiApiKey: "test",
    geminiModel: "gemini-teste",
    groqApiKeys: ["chave-1", "chave-2"],
    groqModel: "groq-teste",
  },
}));
afterEach(() => { vi.unstubAllGlobals(); });

for (const providerOverride of ["gemini", "groq"] as const) {
  const request = { providerOverride, messages: [{ role: "user" as const, content: "Recife" }] };
  it(`${providerOverride} entrega o roteiro simulado`, async () => {
    const result = { choices: [{ message: { content: "Marco Zero" } }] };
    const fetchMock = vi.fn().mockResolvedValue(Response.json(result));
    vi.stubGlobal("fetch", fetchMock);
    await expect(invokeLLM(request)).resolves.toEqual(result);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it(`${providerOverride} informa indisponibilidade`, async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("offline", { status: 503 })));
    await expect(invokeLLM(request)).rejects.toThrow(/503/);
  });
}
