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
        const sessionId = await createSessionIfIdle(
          ctx.user.id,
          input.inputText
        );
        if (!sessionId) {
          throw new TRPCError({
            code: "CONFLICT",
            message: "Espere o roteiro em andamento terminar para criar outro",
          });
        }
        void executePipeline(sessionId, input.inputText).catch(console.error);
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
