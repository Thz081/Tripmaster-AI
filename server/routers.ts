import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, protectedProcedure, router } from "./_core/trpc";
import { z } from "zod";
import {
  createSessionIfIdle,
  deleteSession,
  getSessionById,
  getUserSessions,
} from "./db";
import { executePipeline } from "./agents/pipeline";
import { calcularProgresso } from "@shared/etapas";
import { authRouter } from "./routers/authRouter";
import { TRPCError } from "@trpc/server";

/** Quem tem agentes trabalhando agora, mesmo que já tenha excluído o roteiro */
const gerando = new Set<number>();

async function iniciarRoteiro(userId: number, inputText: string) {
  if (gerando.has(userId)) return null;
  gerando.add(userId);
  let sessionId: string | null = null;
  try {
    sessionId = await createSessionIfIdle(userId, inputText);
  } finally {
    if (!sessionId) gerando.delete(userId);
  }
  if (sessionId) {
    void executePipeline(sessionId, inputText)
      .catch(console.error)
      .finally(() => gerando.delete(userId));
  }
  return sessionId;
}

/** Responde igual para roteiro inexistente e roteiro de outra pessoa */
async function buscarRoteiroDaPessoa(sessionId: string, userId: number) {
  const session = await getSessionById(sessionId);
  if (!session || session.userId !== userId) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Roteiro não encontrado",
    });
  }
  return session;
}

export const appRouter = router({
  system: systemRouter,
  auth: authRouter,

  sessions: router({
    /** Cria o roteiro e inicia os agentes sem esperar o resultado */
    create: protectedProcedure
      .input(
        z.object({
          inputText: z
            .string()
            .trim()
            .min(10, "Descreva a viagem com pelo menos 10 caracteres")
            .max(4000, "Descreva a viagem em até 4.000 caracteres"),
        })
      )
      .mutation(async ({ input, ctx }) => {
        const sessionId = await iniciarRoteiro(ctx.user.id, input.inputText);
        if (!sessionId) {
          throw new TRPCError({
            code: "CONFLICT",
            message: "Espere o roteiro em andamento terminar para criar outro",
          });
        }
        return { sessionId };
      }),

    get: protectedProcedure
      .input(z.object({ sessionId: z.string() }))
      .query(async ({ input, ctx }) => {
        const session = await buscarRoteiroDaPessoa(
          input.sessionId,
          ctx.user.id
        );
        return {
          sessionId: session.id,
          inputText: session.inputText,
          status: session.status,
          currentAgent: session.currentAgent,
          progress:
            session.status === "completed"
              ? 100
              : calcularProgresso(session.currentAgent),
          result: session.result,
          errorMessage: session.errorMessage,
          createdAt: session.createdAt,
          completedAt: session.completedAt,
        };
      }),

    list: protectedProcedure.query(({ ctx }) => getUserSessions(ctx.user.id)),

    delete: protectedProcedure
      .input(z.object({ sessionId: z.string() }))
      .mutation(async ({ input, ctx }) => {
        await buscarRoteiroDaPessoa(input.sessionId, ctx.user.id);
        await deleteSession(input.sessionId);
        return { success: true };
      }),
  }),
});

export type AppRouter = typeof appRouter;
