import { createHash } from "node:crypto";
import { z } from "zod";
import bcrypt from "bcryptjs";
import nodemailer from "nodemailer";
import { publicProcedure, router } from "../_core/trpc";
import { TRPCError } from "@trpc/server";
import { ENV } from "../_core/env";
import { abrirSessao, encerrarSessao } from "../_core/session";
import {
  contarTentativaDeLogin,
  pedidosDeRecuperacao,
  tentativasDeLogin,
} from "../limites";
import {
  getUserByEmailOrUsername,
  createUserLocal,
  updatePasswordByResetToken,
  updateUserResetToken,
  getUserByResetToken,
} from "../db";

const emailSchema = z.string().trim().toLowerCase().email("Email inválido");
// O bcrypt ignora o que passa de 72 bytes
const senhaSchema = z
  .string()
  .min(8, "A senha precisa ter pelo menos 8 caracteres")
  .refine(
    senha => new TextEncoder().encode(senha).length <= 72,
    "A senha é longa demais"
  );
/** O banco guarda só o hash: quem ler a tabela não consegue usar o link */
const hashDoToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

export const authRouter = router({
  /** Quem está conectado, ou null */
  me: publicProcedure.query(({ ctx }) => ctx.user),

  register: publicProcedure
    .input(
      z.object({
        email: emailSchema,
        // Sem @, para ninguém se cadastrar com o e-mail de outra pessoa
        username: z
          .string()
          .trim()
          .min(3, "Nome de usuário muito curto")
          .max(30, "Nome de usuário muito longo")
          .regex(
            /^[\p{L}\p{N}._-]+$/u,
            "Use letras, números, ponto, hífen ou sublinhado no nome de usuário"
          ),
        password: senhaSchema,
      })
    )
    .mutation(async ({ input, ctx }) => {
      const existingUser = await getUserByEmailOrUsername(input.email);
      const existingUserByName = await getUserByEmailOrUsername(input.username);

      if (existingUser || existingUserByName) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "Email ou nome de usuário já em uso",
        });
      }

      const passwordHash = await bcrypt.hash(input.password, 10);

      let id: number;
      try {
        id = await createUserLocal({
          email: input.email,
          username: input.username,
          password: passwordHash,
        });
      } catch (error) {
        // Dois cadastros iguais ao mesmo tempo: o banco recusa o segundo
        const causa = error instanceof Error ? error.cause ?? error : error;
        if ((causa as { code?: string }).code !== "ER_DUP_ENTRY") throw error;
        throw new TRPCError({
          code: "CONFLICT",
          message: "Email ou nome de usuário já em uso",
        });
      }

      if (ENV.cookieSecret) {
        abrirSessao(ctx.req, ctx.res, { id, sessionVersion: 1 });
      }
      return { id, email: input.email, username: input.username };
    }),

  login: publicProcedure
    .input(
      z.object({
        identifier: z
          .string()
          .min(1, "Email ou usuário obrigatório")
          .max(320, "Email ou usuário muito longo"),
        password: z.string().min(1, "Senha obrigatória"),
      })
    )
    .mutation(async ({ input, ctx }) => {
      if (!ENV.cookieSecret) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Autenticação indisponível.",
        });
      }
      const user = await getUserByEmailOrUsername(input.identifier);
      // A mesma conta pode ser escrita de vários jeitos: e-mail, usuário, acento
      const chave = user
        ? `conta:${user.id}`
        : `nome:${input.identifier.toLowerCase()}`;
      // Conta antes de conferir a senha, que é demorado
      contarTentativaDeLogin(chave);

      if (!user || !user.password) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "Credenciais inválidas",
        });
      }

      const isValid = await bcrypt.compare(input.password, user.password);

      if (!isValid) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "Credenciais inválidas",
        });
      }

      tentativasDeLogin.limpar(chave);

      abrirSessao(ctx.req, ctx.res, user);
      return { id: user.id, email: user.email, username: user.username };
    }),

  logout: publicProcedure.mutation(({ ctx }) => {
    encerrarSessao(ctx.req, ctx.res);
    return { success: true };
  }),

  recoverPassword: publicProcedure
    .input(
      z.object({
        email: emailSchema,
      })
    )
    .mutation(async ({ input }) => {
      const { SMTP_USER, SMTP_PASS, APP_PUBLIC_URL } = process.env;
      if (!SMTP_USER || !SMTP_PASS || !APP_PUBLIC_URL) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Recuperação por e-mail indisponível.",
        });
      }

      // Responde como sucesso para não revelar se o e-mail existe
      if (pedidosDeRecuperacao.atingido(input.email)) return { success: true };
      pedidosDeRecuperacao.registrar(input.email);

      const user = await getUserByEmailOrUsername(input.email);
      if (user?.email?.toLowerCase() !== input.email) {
        // Return success even if not found to prevent user enumeration
        return { success: true };
      }

      const resetLink = new URL("/reset-password", APP_PUBLIC_URL);
      const resetToken = crypto.randomUUID();
      resetLink.searchParams.set("token", resetToken);
      const expiry = new Date(Date.now() + 1000 * 60 * 60); // 1 hour

      await updateUserResetToken(user.id, hashDoToken(resetToken), expiry);

      const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: {
          user: SMTP_USER,
          pass: SMTP_PASS,
        },
      });

      try {
        await transporter.sendMail({
          from: SMTP_USER,
          to: input.email,
          subject: "TripMaster AI - Recuperação de Senha",
          html: `<p>Você solicitou a recuperação de senha.</p>
                 <p>Clique no link abaixo para redefinir sua senha:</p>
                 <a href="${resetLink}">${resetLink}</a>
                 <p>Este link é válido por 1 hora.</p>`,
        });
      } catch (error) {
        console.error("Failed to send email:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Falha ao enviar email de recuperação.",
        });
      }

      return { success: true };
    }),

  resetPassword: publicProcedure
    .input(
      z.object({
        token: z.string(),
        newPassword: senhaSchema,
      })
    )
    .mutation(async ({ input }) => {
      const tokenHash = hashDoToken(input.token);
      const user = await getUserByResetToken(tokenHash);
      const tokenInvalido = new TRPCError({
        code: "BAD_REQUEST",
        message: "Token inválido ou expirado.",
      });

      if (!user || !user.resetTokenExpiry || new Date() > user.resetTokenExpiry) {
        throw tokenInvalido;
      }

      const passwordHash = await bcrypt.hash(input.newPassword, 10);

      // Outro envio do mesmo link pode ter chegado antes
      if (!(await updatePasswordByResetToken(tokenHash, passwordHash))) {
        throw tokenInvalido;
      }

      return { success: true };
    }),
});
