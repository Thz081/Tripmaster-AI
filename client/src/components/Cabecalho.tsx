import type { ReactNode } from "react";
import { Link } from "wouter";
import { ThemeToggle } from "./ThemeToggle";

/** Barra do topo. `children` são as ações da página, à direita. */
export function Cabecalho({ children }: { children: ReactNode }) {
  return (
    <header className="sticky top-0 z-40 border-b border-border/40 bg-background/80 backdrop-blur-md print:hidden">
      <div className="container flex items-center gap-2 py-3 sm:gap-4">
        <Link href="/" className="mr-auto flex items-center gap-2">
          <img src="/logo.webp" alt="" className="size-8 rounded-lg" />
          <span className="text-lg font-bold sm:text-xl">TripMaster AI</span>
        </Link>
        <ThemeToggle />
        {children}
      </div>
    </header>
  );
}
