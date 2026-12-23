import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { getQueryKey } from "@trpc/react-query";
import { httpBatchLink, TRPCClientError } from "@trpc/client";
import { createRoot } from "react-dom/client";
import superjson from "superjson";
import { trpc } from "@/lib/trpc";
import App from "./App";
import "./index.css";

// Versões antigas guardavam o acesso aqui, ao alcance de qualquer script
localStorage.removeItem("auth_token");
localStorage.removeItem("auth_user");

/** Se a sessão venceu, confere de novo quem está conectado. A rota privada leva ao login. */
function conferirSessao(error: unknown) {
  if (
    error instanceof TRPCClientError &&
    error.data?.code === "UNAUTHORIZED" &&
    !error.data.path?.startsWith("auth.")
  ) {
    void queryClient.invalidateQueries({ queryKey: getQueryKey(trpc.auth.me) });
  }
}

const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: conferirSessao }),
  mutationCache: new MutationCache({ onError: conferirSessao }),
  defaultOptions: {
    queries: {
      // Repetir só ajuda quando a falha é da rede ou do servidor
      retry: (falhas, error) =>
        falhas < 2 &&
        !(
          error instanceof TRPCClientError &&
          (error.data?.httpStatus ?? 500) < 500
        ),
    },
  },
});

const trpcClient = trpc.createClient({
  links: [httpBatchLink({ url: "/api/trpc", transformer: superjson })],
});

createRoot(document.getElementById("root")!).render(
  <trpc.Provider client={trpcClient} queryClient={queryClient}>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </trpc.Provider>
);
