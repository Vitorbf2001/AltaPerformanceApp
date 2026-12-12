import { Wallet } from "lucide-react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-gradient-to-b from-accent/50 to-background px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-2 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/20">
            <Wallet className="size-6" />
          </span>
          <h1 className="text-xl font-semibold tracking-tight">Finance Hub</h1>
          <p className="text-sm text-muted-foreground">Finanças pessoais e do casal, com clareza.</p>
        </div>
        {children}
      </div>
    </main>
  );
}
