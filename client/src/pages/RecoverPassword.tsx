import { useState } from "react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuthLayout } from "@/components/AuthLayout";
import { CardContent, CardFooter } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Loader2, ArrowLeft } from "lucide-react";

export default function RecoverPassword() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const recoverMutation = trpc.auth.recoverPassword.useMutation({
    onSuccess: () => {
      setSubmitted(true);
      toast.success("Se o email existir, um link de recuperação foi enviado.");
    },
    onError: (error) => {
      toast.error(error.message || "Erro ao processar recuperação");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    recoverMutation.mutate({ email });
  };

  return (
    <AuthLayout titulo="Recuperar senha" descricao="Receba um link no seu e-mail">
      {submitted ? (
        <CardContent className="text-center py-6">
          <p className="text-muted-foreground mb-4">
            Se houver uma conta com esse e-mail, o link chega em alguns minutos. Confira também o spam.
          </p>
          <Link href="/login">
            <Button variant="outline" className="w-full">
              <ArrowLeft className="mr-2 h-4 w-4" /> Voltar para o Login
            </Button>
          </Link>
        </CardContent>
      ) : (
        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
              autoComplete="email"
                type="email"
                placeholder="email@exemplo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </CardContent>
          <CardFooter className="flex flex-col space-y-4 pt-4">
            <Button 
              type="submit" 
              className="w-full" 
              disabled={recoverMutation.isPending}
            >
              {recoverMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Enviar Link de Recuperação
            </Button>
            <div className="text-sm text-center text-muted-foreground">
              Lembrou a senha?{" "}
              <Link href="/login" className="text-primary underline underline-offset-4">
                Voltar para login
              </Link>
            </div>
          </CardFooter>
        </form>
      )}
    </AuthLayout>
  );
}
