export const ENV = {
  appId: process.env.VITE_APP_ID ?? "",
  cookieSecret: process.env.JWT_SECRET ?? "",
  databaseUrl: process.env.DATABASE_URL ?? "",
  oAuthServerUrl: process.env.OAUTH_SERVER_URL ?? "",
  ownerOpenId: process.env.OWNER_OPEN_ID ?? "",
  isProduction: process.env.NODE_ENV === "production",
  forgeApiUrl: process.env.BUILT_IN_FORGE_API_URL ?? "",
  forgeApiKey: process.env.BUILT_IN_FORGE_API_KEY ?? "",
  llmProvider: process.env.LLM_PROVIDER ?? "groq",
  groqApiKey: process.env.GROQ_API_KEY ?? "",
  groqApiKeys: (process.env.GROQ_API_KEYS || process.env.GROQ_API_KEY || "").split(",").map(k => k.trim()).filter(Boolean),
  geminiApiKey: process.env.GEMINI_API_KEY ?? "",
  // A Groq desligou o llama-3.3-70b-versatile em 16/08/2026 e o Google
  // redireciona o gemini-2.5-flash para o gemini-3.5-flash-lite
  geminiModel: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
  groqModel: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
};
