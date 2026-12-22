import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PedidoForm } from "@/components/PedidoForm";
import { Streamdown } from "streamdown";
import { ArrowLeft, Loader2, CheckCircle2, AlertCircle, LogOut, User } from "lucide-react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { SessionHistory } from "@/components/SessionHistory";
import { PEDIDO_VAZIO } from "@shared/pedido";

export default function Planner() {
  const { logout, user } = useAuth();
  const [, navigate] = useLocation();
  const [sessionId, setSessionId] = useState<string | null>(null);

  // tRPC hooks
  const getSessionQuery = trpc.sessions.get.useQuery(
    { sessionId: sessionId || "" },
    { enabled: !!sessionId, refetchInterval: 2000 } // Poll every 2 seconds
  );

  const session = getSessionQuery.data;
  const isProcessing = session?.status === "processing";
  const isCompleted = session?.status === "completed";
  const isError = session?.status === "error";

  // Agent names for display
  const agentNames: Record<string, string> = {
    orchestrator: "Orquestrador",
    profile: "Perfil",
    destinations: "Destinos",
    transport: "Transporte",
    accommodation: "Hospedagem",
    financial: "Financeiro",
    experiences: "Experiências",
    presentation: "Apresentação",
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-secondary">
      {/* Header */}
      <div className="sticky top-0 z-40 border-b border-border/40 bg-background/80 backdrop-blur-md">
        <div className="container flex items-center gap-4 py-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate("/")}
            className="h-10 w-10 shrink-0"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div 
            className="flex items-center gap-2 cursor-pointer hover:opacity-80 transition-opacity"
            onClick={() => navigate("/")}
          >
            <img src="/logo.webp" alt="TripMaster AI Logo" className="w-8 h-8 rounded-lg object-cover" />
            <h1 className="text-xl sm:text-2xl font-bold text-foreground truncate">TRIPMASTER AI</h1>
          </div>
          <div className="flex-1" />
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground hidden sm:flex">
              <User className="h-4 w-4" />
              <span>{user?.username || user?.email}</span>
            </div>
            <Button variant="outline" size="sm" onClick={logout} className="gap-2">
              <LogOut className="h-4 w-4" />
              Sair
            </Button>
          </div>
        </div>
      </div>

      <div className="container py-12">
        <div className="grid gap-8 md:grid-cols-3">
          {/* Main Content */}
          <div className="md:col-span-2 space-y-6">
            {!sessionId ? (
              <PedidoForm inicial={PEDIDO_VAZIO} onCriado={setSessionId} />
            ) : (
              // Result Display
              <div className="space-y-6">
                {/* Status Card */}
                <Card className="p-6 border-border/50">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold text-foreground">Status do Processamento</h3>
                      {isCompleted && (
                        <div className="flex items-center gap-2 text-green-600">
                          <CheckCircle2 className="h-5 w-5" />
                          <span className="text-sm font-medium">Concluído</span>
                        </div>
                      )}
                      {isProcessing && (
                        <div className="flex items-center gap-2 text-blue-600">
                          <Loader2 className="h-5 w-5 animate-spin" />
                          <span className="text-sm font-medium">Processando</span>
                        </div>
                      )}
                      {isError && (
                        <div className="flex items-center gap-2 text-red-600">
                          <AlertCircle className="h-5 w-5" />
                          <span className="text-sm font-medium">Erro</span>
                        </div>
                      )}
                    </div>

                    {/* Progress Bar */}
                    <div className="space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-muted-foreground">Progresso</span>
                        <span className="text-sm font-medium text-foreground">{session?.progress || 0}%</span>
                      </div>
                      <div className="w-full h-2 bg-secondary rounded-full overflow-hidden">
                        <div
                          className="h-full bg-primary transition-all duration-300"
                          style={{ width: `${session?.progress || 0}%` }}
                        />
                      </div>
                    </div>

                    {/* Current Agent */}
                    {session?.currentAgent && (
                      <div className="p-3 rounded-lg bg-primary/10 border border-primary/20">
                        <p className="text-sm">
                          <span className="font-medium text-primary">Agente em execução:</span>{" "}
                          <span className="text-foreground">
                            {agentNames[session.currentAgent] || session.currentAgent}
                          </span>
                        </p>
                      </div>
                    )}

                    {/* Error Message */}
                    {isError && session?.errorMessage && (
                      <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20">
                        <p className="text-sm text-destructive">{session.errorMessage}</p>
                      </div>
                    )}
                  </div>
                </Card>

                {/* Result Display */}
                {isCompleted && session?.result && (
                  <Card className="p-8 border-border/50 prose prose-invert max-w-none">
                    <Streamdown>{session.result}</Streamdown>
                  </Card>
                )}

                {/* New Plan and Download Buttons */}
                {isCompleted && (
                  <div className="flex flex-col sm:flex-row gap-4">
                    <Button
                      size="lg"
                      onClick={() => setSessionId(null)}
                      className="gap-2 bg-primary hover:bg-primary/90 text-primary-foreground flex-1"
                    >
                      Criar Novo Plano
                    </Button>
                    <Button
                      size="lg"
                      variant="outline"
                      onClick={() => window.print()}
                      className="gap-2 flex-1"
                    >
                      Salvar como PDF
                    </Button>
                    <Button
                      size="lg"
                      variant="outline"
                      onClick={() => {
                        if (!session?.result) return;
                        const blob = new Blob([session.result], { type: "text/plain;charset=utf-8" });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = `Plano_TripMaster_${new Date().toISOString().slice(0, 10)}.txt`;
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                      className="gap-2 flex-1"
                    >
                      Baixar Texto
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Sidebar - Session History */}
          <div className="md:col-span-1 print:hidden">
            <Card className="p-6 border-border/50 sticky top-24">
              <h3 className="font-semibold text-foreground mb-4">Histórico</h3>
              <SessionHistory onSelectSession={(id) => setSessionId(id)} currentSessionId={sessionId} />
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}

