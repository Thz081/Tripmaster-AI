import { useEffect } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Loader2,
  Plus,
  Printer,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import { Markdown } from "@/components/Markdown";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { ETAPAS } from "@shared/etapas";
import { lerPedido, type Pedido } from "@shared/pedido";

interface RoteiroProps {
  sessionId: string;
  onNovo: () => void;
  onRefazer: (pedido: Pedido) => void;
}

const terminou = (status?: string) =>
  status === "completed" || status === "error";

export function Roteiro({ sessionId, onNovo, onRefazer }: RoteiroProps) {
  const utils = trpc.useUtils();
  const consulta = trpc.sessions.get.useQuery(
    { sessionId },
    {
      refetchInterval: ({ state }) =>
        terminou(state.data?.status) || state.error ? false : 2000,
    }
  );
  const roteiro = consulta.data;
  const status = roteiro?.status;

  useEffect(() => {
    if (terminou(status)) void utils.sessions.list.invalidate();
  }, [status, utils]);

  if (consulta.isLoading) {
    return (
      <Card className="p-8 items-center">
        <Spinner className="size-6" />
      </Card>
    );
  }

  if (!roteiro) {
    return (
      <Aviso titulo="Não foi possível abrir o roteiro">
        <p>{consulta.error?.message}</p>
        <Button onClick={onNovo}>Criar outro roteiro</Button>
      </Aviso>
    );
  }

  if (status === "error") {
    return (
      <Aviso titulo="O roteiro não ficou pronto">
        <p>{roteiro.errorMessage}</p>
        <Button onClick={() => onRefazer(lerPedido(roteiro.inputText))}>
          <RotateCcw /> Tentar de novo
        </Button>
      </Aviso>
    );
  }

  if (status !== "completed" || !roteiro.result) {
    return (
      <Andamento etapa={roteiro.currentAgent} progresso={roteiro.progress} />
    );
  }

  const texto = roteiro.result;
  const copiar = () =>
    navigator.clipboard.writeText(texto).then(
      () => toast.success("Roteiro copiado"),
      () => toast.error("O navegador não permitiu copiar")
    );

  return (
    <div className="space-y-6">
      <Card className="p-5 sm:p-8 print:border-0 print:p-0 print:shadow-none">
        <Markdown>{texto}</Markdown>
      </Card>
      <div className="grid gap-3 sm:grid-cols-2 print:hidden">
        <Button size="lg" onClick={onNovo}>
          <Plus /> Criar outro roteiro
        </Button>
        <Button size="lg" variant="outline" onClick={() => window.print()}>
          <Printer /> Imprimir ou salvar em PDF
        </Button>
        <Button size="lg" variant="outline" onClick={copiar}>
          <Copy /> Copiar texto
        </Button>
        <Button
          size="lg"
          variant="outline"
          onClick={() => baixar(texto, roteiro.createdAt)}
        >
          <Download /> Baixar texto
        </Button>
      </div>
    </div>
  );
}

function baixar(texto: string, data: Date) {
  const url = URL.createObjectURL(
    new Blob([texto], { type: "text/plain;charset=utf-8" })
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `roteiro-tripmaster-${data.toISOString().slice(0, 10)}.txt`;
  link.click();
  URL.revokeObjectURL(url);
}

function Aviso({
  titulo,
  children,
}: {
  titulo: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="items-center gap-4 p-8 text-center" role="alert">
      <AlertCircle className="size-10 text-destructive" aria-hidden />
      <h1 className="text-xl font-semibold">{titulo}</h1>
      {children}
    </Card>
  );
}

function Andamento({
  etapa,
  progresso,
}: {
  etapa: string | null;
  progresso: number;
}) {
  const atual = Math.max(
    ETAPAS.findIndex(e => e.id === etapa),
    0
  );

  return (
    <Card className="gap-6 p-5 sm:p-8">
      <div>
        <h1 className="text-2xl font-bold mb-2">Montando seu roteiro</h1>
        <p className="text-muted-foreground">
          Você pode sair desta página. O roteiro continua sendo feito e aparece
          no histórico.
        </p>
      </div>
      <Progress value={progresso} aria-label="Progresso do roteiro" />
      <p className="sr-only" role="status">
        Etapa atual: {ETAPAS[atual].nome}
      </p>
      <ol className="grid gap-3 sm:grid-cols-2">
        {ETAPAS.map((e, i) => (
          <li
            key={e.id}
            aria-current={i === atual ? "step" : undefined}
            className={cn(
              "flex items-center gap-3",
              i > atual && "text-muted-foreground",
              i === atual && "font-medium"
            )}
          >
            <span
              className={cn(
                "grid size-7 shrink-0 place-items-center rounded-full border text-xs",
                i < atual &&
                  "border-primary bg-primary text-primary-foreground",
                i === atual && "border-primary text-primary"
              )}
              aria-hidden
            >
              {i < atual ? (
                <Check className="size-4" />
              ) : i === atual ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                i + 1
              )}
            </span>
            {e.nome}
          </li>
        ))}
      </ol>
    </Card>
  );
}
