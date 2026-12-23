import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import { lerSessao } from "./session";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: Awaited<ReturnType<typeof lerSessao>>;
};

export async function createContext({
  req,
  res,
}: CreateExpressContextOptions): Promise<TrpcContext> {
  return { req, res, user: await lerSessao(req) };
}
