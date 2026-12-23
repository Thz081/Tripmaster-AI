import { defineConfig } from "vitest/config";
import path from "path";

const templateRoot = path.resolve(import.meta.dirname);

export default defineConfig(({ mode }) => ({
  root: templateRoot,
  resolve: {
    alias: {
      "@": path.resolve(templateRoot, "client", "src"),
      "@shared": path.resolve(templateRoot, "shared"),
      "@assets": path.resolve(templateRoot, "attached_assets"),
    },
  },
  test: {
    // Os testes com banco usam as mesmas tabelas
    fileParallelism: mode !== "integration",
    environment: "node",
    include: mode === "integration" ? ["server/**/*integration.test.ts"]
      : mode === "live" ? ["server/agents/llm.test.ts"]
      : ["server/**/*.test.ts", "server/**/*.spec.ts"],
    exclude: mode === "integration" || mode === "live" ? []
      : ["server/**/*integration.test.ts", "server/agents/llm.test.ts"],
  },
}));
