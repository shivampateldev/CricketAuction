import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { AppHeader } from "./AppHeader";

// Shared chrome for the dedicated flow pages (create/bid/view/my-auctions) —
// consistent header + back link + centered content width.
export const FlowPageShell = ({ title, subtitle, maxWidth = "max-w-xl", children }) => (
  <div className="relative flex min-h-svh flex-col">
    <AppHeader />
    <main className={`relative z-[1] mx-auto flex w-full ${maxWidth} flex-1 flex-col gap-6 px-6 py-10`}>
      <Link to="/" className="flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft size={16} /> Back
      </Link>
      <div>
        <h1 className="text-2xl font-bold text-foreground">{title}</h1>
        {subtitle && <p className="mt-1 text-muted-foreground">{subtitle}</p>}
      </div>
      {children}
    </main>
  </div>
);
