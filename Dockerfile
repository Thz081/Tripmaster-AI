# Etapa 1: compila a interface e o servidor
FROM node:22-alpine AS builder
WORKDIR /app
RUN npm install -g pnpm@10.4.1
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

# Etapa 2: leva só o necessário para rodar
FROM node:22-alpine
WORKDIR /app
RUN npm install -g pnpm@10.4.1
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile --prod
COPY --from=builder /app/dist ./dist
COPY drizzle ./drizzle
COPY server/agents/prompts ./server/agents/prompts

ENV NODE_ENV=production PORT=3000
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD wget -qO- http://localhost:3000/api/trpc/system.health || exit 1

# O processo não precisa de acesso de root
USER node
CMD ["node", "dist/index.js"]
