import { Outlet, Link } from "react-router-dom";

// Minimal chrome — maximizes screen space for the live bidding view (Phase 2 §4).
export const AuctionLayout = () => (
  <div className="flex min-h-svh flex-col">
    <header className="clay bg-card sticky top-4 z-10 mx-4 mt-4 flex items-center justify-between rounded-3xl px-5 py-2.5 sm:mx-6">
      <Link to="/" className="text-sm font-medium text-muted-foreground hover:text-foreground">
        ← Leave auction
      </Link>
      <span className="text-sm font-bold text-foreground">AuctionZone Live</span>
    </header>
    <main className="flex-1 p-4 sm:p-6">
      <Outlet />
    </main>
  </div>
);
