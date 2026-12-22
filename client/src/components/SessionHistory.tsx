import { useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { trpc, type RouterOutputs } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { lerPedido } from "@shared/pedido";

type Item = RouterOutputs["sessions"]["list"][number];

const SITUACAO: Record<Item["status"], { nome: string; cor: string }> = {
  pending: { nome: "Na fila", cor: "text-blue-800 dark:text-blue-300" },
  processing: { nome: "Gerando", cor: "text-blue-800 dark:text-blue-300" },
  completed: { nome: "Pronto", cor: "text-green-800 dark:text-green-300" },
  error: { nome: "Falhou", cor: "text-red-800 dark:text-red-300" },
};

interface SessionHistoryProps {
  currentSessionId: string | null;
  onSelectSession: (id: string) => void;
  onDeleted: (id: string) => void;
}

export function SessionHistory({
  currentSessionId,
  onSelectSession,
  onDeleted,
}: SessionHistoryProps) {
  const [excluindo, setExcluindo] = useState<Item | null>(null);
  const lista = trpc.sessions.list.useQuery();
  const excluir = trpc.sessions.delete.useMutation({
    onSuccess: (_data, { sessionId }) => {
      void lista.refetch();
      onDeleted(sessionId);
      toast.success("Roteiro excluído");
    },
    onError: error => toast.error(error.message),
  });

  if (lista.isLoading) return <Spinner className="mx-auto my-6" />;

  if (lista.isError) {
    return (
      <div className="space-y-3 text-sm">
        <p>Não foi possível carregar o histórico.</p>
        <Button variant="outline" size="sm" onClick={() => lista.refetch()}>
          Tentar de novo
        </Button>
      </div>
    );
  }

  if (!lista.data?.length) {
    return (
      <p className="py-4 text-center text-sm text-muted-foreground">
        Seus roteiros vão aparecer aqui.
      </p>
    );
  }

  return (
    <>
      <ul className="max-h-96 space-y-2 overflow-y-auto p-1 -m-1">
        {lista.data.map(item => {
          const { texto } = lerPedido(item.inputText);
          const situacao = SITUACAO[item.status];
          const aberto = item.sessionId === currentSessionId;
          return (
            <li
              key={item.sessionId}
              className={cn(
                "flex items-start gap-1 rounded-lg border p-1 transition-colors hover:border-primary/50",
                aberto && "border-primary bg-primary/10"
              )}
            >
              <button
                type="button"
                className="min-w-0 flex-1 rounded-md p-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-current={aberto || undefined}
                onClick={() => onSelectSession(item.sessionId)}
              >
                <span className="line-clamp-2 text-sm font-medium">
                  {texto}
                </span>
                <span className="mt-1 flex gap-2 text-xs">
                  <span className="opacity-80">
                    {item.createdAt.toLocaleDateString("pt-BR")}
                  </span>
                  <span className={cn("font-medium", situacao.cor)}>
                    {situacao.nome}
                  </span>
                </span>
              </button>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Excluir roteiro: ${texto.slice(0, 60)}`}
                onClick={() => setExcluindo(item)}
              >
                <Trash2 />
              </Button>
            </li>
          );
        })}
      </ul>

      <AlertDialog
        open={excluindo !== null}
        onOpenChange={aberto => !aberto && setExcluindo(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir este roteiro?</AlertDialogTitle>
            <AlertDialogDescription>
              Não dá para recuperar depois.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                excluindo && excluir.mutate({ sessionId: excluindo.sessionId })
              }
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
