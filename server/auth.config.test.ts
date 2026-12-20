import { afterEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
import { ENV } from "./_core/env";
import { appRouter } from "./routers";

const configuredSecret = ENV.cookieSecret;
const caller = appRouter.createCaller({
  user: null,
  req: { headers: {} } as TrpcContext["req"],
  res: {} as TrpcContext["res"],
});

afterEach(() => {
  ENV.cookieSecret = configuredSecret;
  vi.unstubAllEnvs();
});

describe("configuração de autenticação", () => {
  it("interrompe o login quando o segredo de sessão não foi configurado", async () => {
    ENV.cookieSecret = "";
    await expect(caller.auth.login({ identifier: "teste", password: "exemplo" }))
      .rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
  });

  it("suspende a recuperação de senha quando falta o endereço público", async () => {
    vi.stubEnv("APP_PUBLIC_URL", "");
    await expect(caller.auth.recoverPassword({ email: "teste@example.com" }))
      .rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
  });
});
