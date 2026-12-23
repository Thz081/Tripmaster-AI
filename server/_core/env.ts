export const ENV = {
  cookieSecret: process.env.JWT_SECRET ?? "",
  isProduction: process.env.NODE_ENV === "production",
  llmProvider: process.env.LLM_PROVIDER || "gemini",
  groqApiKeys: (process.env.GROQ_API_KEYS || process.env.GROQ_API_KEY || "").split(",").map(k => k.trim()).filter(Boolean),
  geminiApiKey: process.env.GEMINI_API_KEY ?? "",
  // A Groq desligou o llama-3.3-70b-versatile em 16/08/2026 e o Google
  // redireciona o gemini-2.5-flash para o gemini-3.5-flash-lite
  geminiModel: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
  groqModel: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
};
