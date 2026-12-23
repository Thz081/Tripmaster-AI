import fs from "node:fs/promises";
import path from "node:path";
import type { z } from "zod";
import type { Etapa } from "@shared/etapas";
import { ENV } from "../_core/env";
import { invokeLLM } from "../_core/llm";

const MAX_TENTATIVAS = 3;
const PASTA_PROMPTS = path.join(process.cwd(), "server", "agents", "prompts");

/** A IA respondeu, mas o texto não serve. Vale pedir de novo com um aviso. */
class RespostaInvalida extends Error {}

function lerJSON<T>(texto: string, schema: z.ZodType<T>): T {
  const bloco = texto.match(/\{[\s\S]*\}/);
  if (!bloco) throw new RespostaInvalida("A resposta não tem JSON");
  try {
    return schema.parse(JSON.parse(bloco[0]));
  } catch (error) {
    throw new RespostaInvalida(`JSON inválido: ${error}`);
  }
}

/**
 * Executa um agente. Com `schema`, exige JSON e devolve os dados validados.
 * Se a primeira tentativa falhar e houver chave da Groq, as próximas usam a Groq.
 */
export async function runAgent<T = string>(
  agente: Etapa,
  pedido: string,
  contexto = "",
  schema?: z.ZodType<T>
): Promise<T> {
  const prompt = await fs.readFile(
    path.join(PASTA_PROMPTS, `${agente}.md`),
    "utf-8"
  );
  const mensagem = contexto
    ? `${contexto}\n\n---\n\nPedido da pessoa:\n${pedido}`
    : pedido;

  let ultimoErro: unknown;
  for (let tentativa = 1; tentativa <= MAX_TENTATIVAS; tentativa++) {
    const aviso =
      ultimoErro instanceof RespostaInvalida
        ? "\n\nATENÇÃO: a resposta anterior veio incompleta ou fora do formato. Responda com o JSON completo e mais curto."
        : "";
    try {
      const resposta = await invokeLLM({
        messages: [
          { role: "system", content: prompt },
          { role: "user", content: mensagem + aviso },
        ],
        responseFormat: schema ? { type: "json_object" } : undefined,
        providerOverride:
          tentativa > 1 && ENV.groqApiKeys.length > 0 ? "groq" : undefined,
      });
      const texto = resposta.choices[0]?.message?.content?.trim();
      if (!texto) throw new RespostaInvalida("A resposta veio vazia");
      return schema ? lerJSON(texto, schema) : (texto as T);
    } catch (error) {
      ultimoErro = error;
      console.warn(
        `[${agente}] Tentativa ${tentativa}/${MAX_TENTATIVAS} falhou:`,
        error instanceof Error ? error.message : error
      );
    }
  }
  throw new Error(`O agente ${agente} falhou`, { cause: ultimoErro });
}
