import { ENV } from "./env";

export type Provedor = "gemini" | "groq";

export type InvokeParams = {
  messages: { role: "system" | "user" | "assistant"; content: string }[];
  responseFormat?: { type: "json_object" };
  providerOverride?: Provedor;
};

export type InvokeResult = {
  choices: {
    message: { content: string | null };
    finish_reason?: string | null;
  }[];
};

const URLS: Record<Provedor, string> = {
  gemini:
    "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
  groq: "https://api.groq.com/openai/v1/chat/completions",
};

/** `auto` começa pelo Gemini. A troca para a Groq acontece em runAgent. */
function escolherProvedor(preferido?: Provedor): Provedor {
  return preferido ?? (ENV.llmProvider === "groq" ? "groq" : "gemini");
}

/** Tempo máximo de uma resposta, para o roteiro não ficar preso */
const LIMITE_RESPOSTA_MS = 90_000;

const esperar = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export async function invokeLLM(params: InvokeParams): Promise<InvokeResult> {
  const provedor = escolherProvedor(params.providerOverride);
  const chaves =
    provedor === "groq" ? ENV.groqApiKeys : [ENV.geminiApiKey].filter(Boolean);
  if (chaves.length === 0) {
    throw new Error(`Chave de API não configurada para ${provedor}`);
  }

  const corpo = JSON.stringify({
    model: provedor === "groq" ? ENV.groqModel : ENV.geminiModel,
    messages: params.messages,
    // Na Groq, o limite por minuto soma o prompt e o max_tokens
    max_tokens: provedor === "groq" ? 4000 : 8192,
    // O Gemini corta a resposta quando recebe response_format
    ...(params.responseFormat && provedor === "groq"
      ? { response_format: params.responseFormat }
      : {}),
  });

  // O Gemini falha logo para dar lugar à Groq. Na Groq, vale trocar de chave ou esperar
  const tentativas = provedor === "groq" ? Math.max(chaves.length * 2, 3) : 1;
  for (let tentativa = 1; ; tentativa++) {
    const resposta = await fetch(URLS[provedor], {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${chaves[(tentativa - 1) % chaves.length]}`,
      },
      body: corpo,
      signal: AbortSignal.timeout(LIMITE_RESPOSTA_MS),
    });
    if (resposta.ok) return (await resposta.json()) as InvokeResult;

    const detalhe = await resposta.text();
    if (resposta.status !== 429 || tentativa >= tentativas) {
      throw new Error(`${provedor} respondeu ${resposta.status}: ${detalhe}`);
    }

    const segundos = Number(detalhe.match(/try again in ([\d.]+)s/)?.[1] ?? 0);
    const temOutraChave = tentativa < chaves.length;
    const espera = temOutraChave
      ? 500
      : Math.max(segundos * 1000 + 1500, 2000 * tentativa);
    console.warn(`[IA] Limite da ${provedor}. Nova tentativa em ${espera} ms`);
    await esperar(espera);
  }
}
