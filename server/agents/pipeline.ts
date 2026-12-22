import type { Etapa } from "@shared/etapas";
import { runAgent } from "./base";
import {
  updateSessionStatus,
  updateSessionContext,
  updateSessionResult,
  updateSessionError,
} from "../db";
import { z } from "zod";
import { PipelineContext, buildContextString } from "./utils";

class RoteiroExcluido extends Error {}

/** Registra a etapa. Se a pessoa excluiu o roteiro, para antes de gastar mais IA. */
async function avancar(sessionId: string, etapa: Etapa) {
  if (!(await updateSessionStatus(sessionId, "processing", etapa))) {
    throw new RoteiroExcluido();
  }
}

/**
 * Execute the pipeline of 8 agents.
 * Independent agents are run in parallel to reduce processing time.
 */
export async function executePipeline(
  sessionId: string,
  userInput: string
): Promise<void> {
  const context: PipelineContext = {};
  
  // Generic JSON schema to force structured outputs without redefining all fields
  const jsonSchema = z.record(z.string(), z.any());

  try {
    // 1. Orchestrator
    await avancar(sessionId, "orchestrator");
    context.orchestrator = await runAgent("orchestrator", userInput);
    await updateSessionContext(sessionId, context);

    // 2. Profile
    await avancar(sessionId, "profile");
    context.profile = await runAgent("profile", userInput, context.orchestrator, jsonSchema);
    await updateSessionContext(sessionId, context);

    // 3. Destinations
    await avancar(sessionId, "destinations");
    const destContext = `User Profile:\n${JSON.stringify(context.profile)}`;
    context.destinations = await runAgent("destinations", userInput, destContext, jsonSchema);
    await updateSessionContext(sessionId, context);

    // 4. Sequential Execution: Transport, Accommodation, Experiences
    // These used to run in parallel, but causing massive Token Per Minute (TPM) spikes on free tier LLMs
    // Running sequentially prevents the 429 Payload Too Large / Rate Limit errors
    await avancar(sessionId, "transport");
    const parallelContext = `User Profile:\n${JSON.stringify(context.profile)}\n\nDestination Options:\n${JSON.stringify(context.destinations)}`;
    
    const transport = await runAgent("transport", userInput, parallelContext, jsonSchema);
    context.transport = transport;
    await updateSessionContext(sessionId, context);

    await avancar(sessionId, "accommodation");
    const accommodation = await runAgent("accommodation", userInput, parallelContext, jsonSchema);
    context.accommodation = accommodation;
    await updateSessionContext(sessionId, context);

    await avancar(sessionId, "experiences");
    const experiences = await runAgent("experiences", userInput, parallelContext, jsonSchema);
    context.experiences = experiences;
    await updateSessionContext(sessionId, context);

    // 5. Financial
    // Financial needs transport, accommodation and experiences costs
    await avancar(sessionId, "financial");
    const financialContext = `Budget: ${context.profile?.budget_brl}\nTransport Costs:\n${JSON.stringify(context.transport)}\nAccommodation Costs:\n${JSON.stringify(context.accommodation)}\nExperiences Costs:\n${JSON.stringify(context.experiences)}`;
    context.financial = await runAgent("financial", userInput, financialContext, jsonSchema);
    await updateSessionContext(sessionId, context);

    // 6. Presentation
    // Presentation needs everything to build the final markdown
    await avancar(sessionId, "presentation");
    const finalContext = buildContextString(context);
    context.presentation = await runAgent("presentation", userInput, finalContext);
    await updateSessionContext(sessionId, context);

    // Finalize
    await updateSessionResult(sessionId, context.presentation || "");
    await updateSessionStatus(sessionId, "completed");
  } catch (error) {
    if (error instanceof RoteiroExcluido) return;
    // O motivo técnico fica no log. A pessoa recebe uma mensagem que ela entende
    console.error(`[Roteiro ${sessionId}]`, error);
    await updateSessionError(
      sessionId,
      "Não foi possível gerar o roteiro agora. Tente de novo em alguns minutos."
    );
  }
}
