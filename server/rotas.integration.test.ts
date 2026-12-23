import { beforeEach, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";
import type { TrpcContext } from "./_core/context";
import { ENV } from "./_core/env";
import { lerSessao } from "./_core/session";
import { executePipeline } from "./agents/pipeline";
import {
  getDb,
  getSessionById,
  getUserByEmailOrUsername,
  markInterruptedSessions,
  updateSessionStatus,
} from "./db";
import { appRouter } from "./routers";

if (
  !process.env.DATABASE_URL?.match(
    /^mysql:\/\/[^@]+@(localhost|127\.0\.0\.1)(:\d+)?\/app_test(\?|$)/
  )
) {
  throw new Error("Use um MySQL local descartável com o banco app_test");
}

const envio = vi.hoisted(() => vi.fn());
vi.mock("nodemailer", () => ({
  default: { createTransport: () => ({ sendMail: envio }) },
}));
vi.mock("./agents/pipeline", () => ({
  executePipeline: vi.fn().mockResolvedValue(undefined),
}));

const senha = "senha-de-teste";
let numero = 0;

function navegador() {
  let cookie = "";
  const req = { headers: {}, protocol: "http" } as TrpcContext["req"];
  const res = {
    cookie: (nome: string, valor: string) => void (cookie = `${nome}=${valor}`),
    clearCookie: () => void (cookie = ""),
  } as unknown as TrpcContext["res"];
  return {
    async api() {
      req.headers.cookie = cookie;
      return appRouter.createCaller({ req, res, user: await lerSessao(req) });
    },
  };
}

async function novaConta() {
  const nome = `pessoa${++numero}`;
  const email = `${nome}@example.com`;
  const aba = navegador();
  await (await aba.api()).auth.register({ email, username: nome, password: senha });
  await (await aba.api()).auth.login({ identifier: nome, password: senha });
  return { nome, email, aba };
}

beforeEach(async () => {
  ENV.cookieSecret = "segredo-so-para-testes";
  envio.mockReset();
  const db = await getDb();
  await db!.execute(sql`delete from sessions`);
  await db!.execute(sql`delete from users`);
});

describe("acesso", () => {
  it("entra, reconhece a pessoa e sai", async () => {
    const { nome, aba } = await novaConta();
    expect(await (await aba.api()).auth.me()).toMatchObject({ username: nome });
    await (await aba.api()).auth.logout();
    expect(await (await aba.api()).auth.me()).toBeNull();
  });

  it("recusa e-mail repetido, inclusive em cadastros simultâneos", async () => {
    const api = await navegador().api();
    const cadastro = (username: string) =>
      api.auth.register({ email: "Ana@example.com", username, password: senha });
    const resultados = await Promise.allSettled([
      cadastro("ana.um"),
      cadastro("ana.dois"),
    ]);
    expect(resultados.filter(r => r.status === "fulfilled")).toHaveLength(1);
    await expect(cadastro("ana.tres")).rejects.toMatchObject({
      code: "CONFLICT",
    });
  });

  it("não aceita um e-mail como nome de usuário", async () => {
    const api = await navegador().api();
    await expect(
      api.auth.register({
        email: "bia@example.com",
        username: "outra@example.com",
        password: senha,
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("troca a senha uma vez pelo link e encerra as sessões abertas", async () => {
    vi.stubEnv("SMTP_USER", "teste");
    vi.stubEnv("SMTP_PASS", "teste");
    vi.stubEnv("APP_PUBLIC_URL", "https://example.com");
    const { email, aba } = await novaConta();
    const api = await navegador().api();
    await api.auth.recoverPassword({ email });

    const html: string = envio.mock.calls[0][0].html;
    const token = html.match(/token=([\w-]+)/)![1];
    const user = await getUserByEmailOrUsername(email);
    expect(user!.resetToken).not.toBe(token);

    await api.auth.resetPassword({ token, newPassword: "outra-senha" });
    expect(await (await aba.api()).auth.me()).toBeNull();
    await expect(
      api.auth.resetPassword({ token, newPassword: "mais-uma-senha" })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    vi.unstubAllEnvs();
  });
});

describe("limites", () => {
  const erros = (resultados: PromiseSettledResult<unknown>[], code: string) =>
    resultados.filter(r => r.status === "rejected" && r.reason.code === code)
      .length;

  it("confere no máximo 5 senhas, mesmo com tentativas simultâneas", async () => {
    const { nome } = await novaConta();
    const api = await navegador().api();
    const resultados = await Promise.allSettled(
      Array.from({ length: 20 }, (_, i) =>
        api.auth.login({ identifier: nome, password: `errada-${i}` })
      )
    );
    expect(erros(resultados, "UNAUTHORIZED")).toBe(5);
    expect(erros(resultados, "TOO_MANY_REQUESTS")).toBe(15);
  });

  it("soma as tentativas por e-mail, usuário e variações do nome", async () => {
    const { nome, email } = await novaConta();
    const api = await navegador().api();
    const errar = (identifier: string) =>
      api.auth.login({ identifier, password: "errada" });
    // O MySQL trata acento e maiúscula como iguais ao procurar a conta
    for (const nomeUsado of [nome, email, nome.toUpperCase()]) {
      await expect(errar(nomeUsado)).rejects.toMatchObject({
        code: "UNAUTHORIZED",
      });
    }
    const comAcento = nome.replace("pessoa", "pessoá");
    await expect(errar(comAcento)).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    await expect(errar(email)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    for (const nomeUsado of [nome, email, comAcento]) {
      await expect(errar(nomeUsado)).rejects.toMatchObject({
        code: "TOO_MANY_REQUESTS",
      });
    }
  });

  it("usa o link de recuperação uma vez, mesmo com dois envios juntos", async () => {
    vi.stubEnv("SMTP_USER", "teste");
    vi.stubEnv("SMTP_PASS", "teste");
    vi.stubEnv("APP_PUBLIC_URL", "https://example.com");
    const { email } = await novaConta();
    const api = await navegador().api();
    await api.auth.recoverPassword({ email });
    vi.unstubAllEnvs();
    const html: string = envio.mock.calls[0][0].html;
    const token = html.match(/token=([\w-]+)/)![1];
    const resultados = await Promise.allSettled(
      ["primeira-senha", "segunda-senha"].map(newPassword =>
        api.auth.resetPassword({ token, newPassword })
      )
    );
    expect(resultados.filter(r => r.status === "fulfilled")).toHaveLength(1);
    expect(erros(resultados, "BAD_REQUEST")).toBe(1);
  });
});

describe("roteiros", () => {
  const pedido = { inputText: "Quero conhecer Recife em julho" };

  it("exige uma conta", async () => {
    const api = await navegador().api();
    await expect(api.sessions.list()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });

  it("não mostra nem exclui o roteiro de outra pessoa", async () => {
    const ana = await (await novaConta()).aba.api();
    const bia = await (await novaConta()).aba.api();
    const { sessionId } = await ana.sessions.create(pedido);
    for (const acao of [bia.sessions.get, bia.sessions.delete]) {
      await expect(acao({ sessionId })).rejects.toMatchObject({
        code: "NOT_FOUND",
      });
    }
    expect(await bia.sessions.list()).toEqual([]);
    expect(await ana.sessions.list()).toHaveLength(1);
  });

  it("gera um por vez, mesmo com dois cliques", async () => {
    vi.mocked(executePipeline).mockClear();
    const api = await (await novaConta()).aba.api();
    const resultados = await Promise.allSettled([
      api.sessions.create(pedido),
      api.sessions.create(pedido),
    ]);
    expect(resultados.filter(r => r.status === "fulfilled")).toHaveLength(1);
    expect(executePipeline).toHaveBeenCalledTimes(1);

    const [{ sessionId }] = await api.sessions.list();
    await updateSessionStatus(sessionId, "completed");
    await expect(api.sessions.create(pedido)).resolves.toBeDefined();
  });

  it("excluir o roteiro não libera outro enquanto a IA ainda trabalha", async () => {
    let terminar = () => {};
    vi.mocked(executePipeline).mockImplementationOnce(
      () => new Promise<void>(resolve => (terminar = resolve))
    );
    const api = await (await novaConta()).aba.api();
    const { sessionId } = await api.sessions.create(pedido);
    await api.sessions.delete({ sessionId });
    await expect(api.sessions.create(pedido)).rejects.toMatchObject({
      code: "CONFLICT",
    });
    terminar();
    await expect(api.sessions.create(pedido)).resolves.toBeDefined();
  });

  it("libera quem ficou preso quando o servidor parou", async () => {
    const api = await (await novaConta()).aba.api();
    const { sessionId } = await api.sessions.create(pedido);
    expect(await markInterruptedSessions()).toBe(1);
    expect((await getSessionById(sessionId))?.status).toBe("error");
    await expect(api.sessions.create(pedido)).resolves.toBeDefined();
  });
});
