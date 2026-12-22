import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader } from "@/components/ui/card";
import { ThemeToggle } from "./ThemeToggle";

interface AuthLayoutProps {
  titulo: string;
  descricao: string;
  children: ReactNode;
}

export function AuthLayout({ titulo, descricao, children }: AuthLayoutProps) {
  return (
    <main className="relative min-h-screen flex items-center justify-center bg-muted/30 px-4 py-20">
      <Button asChild variant="ghost" className="absolute top-4 left-4">
        <Link href="/">
          <ArrowLeft /> Voltar
        </Link>
      </Button>
      <ThemeToggle className="absolute top-4 right-4" />

      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1 text-center">
          <img
            src="/logo.webp"
            alt=""
            className="mx-auto mb-4 size-20 rounded-2xl shadow-lg"
          />
          <h1 className="text-2xl font-bold">{titulo}</h1>
          <CardDescription>{descricao}</CardDescription>
        </CardHeader>
        {children}
      </Card>
    </main>
  );
}
