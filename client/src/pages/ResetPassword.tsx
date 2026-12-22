import { useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuthLayout } from "@/components/AuthLayout";
import { CardContent, CardFooter } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

export default function ResetPassword() {
  const token = new URLSearchParams(useSearch()).get("token");
  const [newPassword, setNewPassword] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [, setLocation] = useLocation();
  const diferentes = confirmacao !== "" && confirmacao !== newPassword;

  const resetMutation = trpc.auth.resetPassword.useMutation({
    onSuccess: () => {
      toast.success("Senha redefinida com sucesso! Você já pode fazer login.");
      setLocation("/login");
    },
    onError: (error) => {
      toast.error(error.message || "Erro ao redefinir senha");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || newPassword !== confirmacao) return;
    resetMutation.mutate({ token, newPassword });
  };

  if (!token) {
    return (
      <AuthLayout
        titulo="Link incompleto"
        descricao="Abra o link inteiro que chegou no seu e-mail ou peça outro."
      >
        <CardFooter>
          <Button asChild className="w-full">
            <Link href="/recover-password">Pedir outro link</Link>
          </Button>
        </CardFooter>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout titulo="Nova senha" descricao="Escolha a senha que vai usar a partir de agora">
      <form onSubmit={handleSubmit}>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="password">Nova Senha</Label>
            <Input
              id="password"
              autoComplete="new-password"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              minLength={8}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirmacao">Repita a nova senha</Label>
            <Input
              id="confirmacao"
              type="password"
              autoComplete="new-password"
              value={confirmacao}
              onChange={e => setConfirmacao(e.target.value)}
              aria-invalid={diferentes}
              aria-describedby="aviso-senha"
              required
            />
            <p id="aviso-senha" className="text-sm text-destructive" role="status">
              {diferentes && "As senhas estão diferentes"}
            </p>
          </div>
        </CardContent>
        <CardFooter className="pt-4">
          <Button 
            type="submit" 
            className="w-full" 
            disabled={resetMutation.isPending || diferentes}
          >
            {resetMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Redefinir Senha
          </Button>
        </CardFooter>
      </form>
    </AuthLayout>
  );
}
