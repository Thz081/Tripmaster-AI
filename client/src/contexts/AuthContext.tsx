import { createContext, useContext, type ReactNode } from "react";
import { toast } from "sonner";
import { trpc, type RouterOutputs } from "@/lib/trpc";

type User = NonNullable<RouterOutputs["auth"]["me"]>;

interface AuthContextType {
  user: User | null;
  /** Ainda não se sabe se há uma sessão aberta */
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (user: User) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const utils = trpc.useUtils();
  const me = trpc.auth.me.useQuery(undefined, { staleTime: 5 * 60_000 });
  const sair = trpc.auth.logout.useMutation({
    onSuccess: async () => {
      utils.auth.me.setData(undefined, null);
      // O próximo a entrar neste navegador não pode ver o histórico anterior
      await utils.sessions.invalidate(undefined, { refetchType: "none" });
      toast.success("Você saiu da conta");
    },
    onError: () => toast.error("Não foi possível sair. Tente de novo."),
  });

  const user = me.data ?? null;
  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading: me.isLoading,
        isAuthenticated: user !== null,
        login: novo => utils.auth.me.setData(undefined, novo),
        logout: () => sair.mutate(),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
