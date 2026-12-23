import express, { type Express } from "express";
import fs from "node:fs";
import path from "node:path";

export function serveStatic(app: Express) {
  const pasta = path.resolve(import.meta.dirname, "public");
  // Falha ao iniciar, e não no primeiro acesso, se faltar o pnpm build
  const pagina = fs.readFileSync(path.join(pasta, "index.html"), "utf-8");

  // O nome destes arquivos muda a cada versão, então o navegador pode guardá-los
  app.use(
    "/assets",
    express.static(path.join(pasta, "assets"), {
      immutable: true,
      maxAge: "1y",
      fallthrough: false,
    })
  );
  app.use(express.static(pasta, { index: false }));

  // As rotas das telas ficam no navegador
  app.get("*", (_req, res) => {
    res.set("Cache-Control", "no-cache").type("html").send(pagina);
  });
}
