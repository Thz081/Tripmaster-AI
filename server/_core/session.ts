import { parse } from "cookie";
import type { Request, Response } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { COOKIE_NAME } from "@shared/const";
import { getUserById } from "../db";
import { getSessionCookieOptions, SESSAO_MS } from "./cookies";
import { ENV } from "./env";

const conteudoSchema = z.object({ userId: z.number(), versao: z.number() });

export function abrirSessao(
  req: Request,
  res: Response,
  user: { id: number; sessionVersion: number }
) {
  const token = jwt.sign(
    { userId: user.id, versao: user.sessionVersion },
    ENV.cookieSecret,
    { expiresIn: SESSAO_MS / 1000 }
  );
  res.cookie(COOKIE_NAME, token, {
    ...getSessionCookieOptions(req),
    maxAge: SESSAO_MS,
  });
}

export function encerrarSessao(req: Request, res: Response) {
  res.clearCookie(COOKIE_NAME, getSessionCookieOptions(req));
}

export async function lerSessao(req: Request) {
  const token = parse(req.headers.cookie ?? "")[COOKIE_NAME];
  if (!token || !ENV.cookieSecret) return null;

  let conteudo;
  try {
    conteudo = conteudoSchema.parse(
      jwt.verify(token, ENV.cookieSecret, { algorithms: ["HS256"] })
    );
  } catch {
    return null;
  }

  const user = await getUserById(conteudo.userId);
  if (!user || user.sessionVersion !== conteudo.versao) {
    return null;
  }
  return { id: user.id, email: user.email, username: user.username };
}
