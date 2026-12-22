import type { CookieOptions, Request } from "express";

export const SESSAO_MS = 7 * 24 * 60 * 60 * 1000;

function conexaoSegura(req: Request) {
  if (req.protocol === "https") return true;
  // Atrás de um proxy, como Nginx ou Traefik
  const proto = req.headers["x-forwarded-proto"];
  const primeiro = Array.isArray(proto) ? proto[0] : proto?.split(",")[0];
  return primeiro?.trim().toLowerCase() === "https";
}

export function getSessionCookieOptions(req: Request): CookieOptions {
  return {
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure: conexaoSegura(req),
  };
}
