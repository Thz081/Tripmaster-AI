import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ETAPAS, calcularProgresso } from "@shared/etapas";

const pasta = path.join(import.meta.dirname, "prompts");

describe("prompts dos agentes", () => {
  it.each(ETAPAS.map(e => e.id))("%s tem prompt com as regras comuns", id => {
    const texto = fs.readFileSync(path.join(pasta, `${id}.md`), "utf8");
    expect(texto).toContain("português do Brasil");
    expect(texto).toContain("estimativas");
  });

  it("não deixa prompt sem etapa", () => {
    const arquivos = fs.readdirSync(pasta).map(f => f.replace(/\.md$/, ""));
    expect(arquivos.sort()).toEqual(ETAPAS.map(e => e.id).sort());
  });

  it("o progresso só aumenta", () => {
    const valores = ETAPAS.map(e => calcularProgresso(e.id));
    expect(valores).toEqual([...valores].sort((a, b) => a - b));
    expect(calcularProgresso(null)).toBe(0);
  });
});
