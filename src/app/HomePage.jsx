import { useNavigate } from "react-router-dom";
import { PlusCircle, Gavel, Eye } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { FullPageSpinner } from "../components/ui/Spinner";
import { AppHeader } from "../components/layout/AppHeader";
import { AuthGate } from "./AuthGate";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { CoinIcon } from "../components/ui/CoinIcon";

const CHOICES = [
  {
    to: "/create",
    icon: PlusCircle,
    title: "Create Auction",
    description: "Set up teams, leaders, and the player pool — get shareable codes instantly.",
    cta: "Start creating",
    tone: "text-primary",
  },
  {
    to: "/bid",
    icon: Gavel,
    title: "Bid in Auction",
    description: "Got a team leader code? Enter it to claim your team and start bidding live.",
    cta: "Join to bid",
    tone: "text-warning",
  },
  {
    to: "/view",
    icon: Eye,
    title: "View Auction",
    description: "Watch a live auction unfold in real time with a viewer code.",
    cta: "Join to watch",
    tone: "text-success",
  },
];

// The landing page is just a choice of three flows — each one redirects to
// its own dedicated page, kept deliberately uncluttered (Phase: 3-card pivot).
export const HomePage = () => {
  const { isAuthenticated, isBootstrapping } = useAuth();
  const navigate = useNavigate();

  if (isBootstrapping) return <FullPageSpinner />;
  if (!isAuthenticated) return <AuthGate />;

  return (
    <div className="relative flex min-h-svh flex-col">
      <AppHeader />

      <main className="relative z-[1] mx-auto flex w-full max-w-5xl flex-1 -translate-y-6 flex-col items-center justify-center gap-10 px-6 py-12 sm:-translate-y-10">
        <div className="flex flex-col items-center gap-2 text-center">
          <CoinIcon
            size="xl"
            className="h-20 w-20 sm:h-24 sm:w-24"
            style={{ filter: "drop-shadow(4px 6px 10px var(--clay-dark))" }}
          />
          <h1 className="mt-1 text-5xl font-extrabold tracking-tight text-foreground drop-shadow-[3px_4px_0_var(--clay-dark)] sm:text-6xl">
            AuctionZone
          </h1>
          <p className="max-w-md text-muted-foreground">
            The live cricket auction platform — pick a path below.
          </p>
        </div>

        <div className="w-full">
          <h2 className="mb-6 text-center text-xl font-bold text-foreground">What would you like to do?</h2>
          <div className="grid w-full gap-6 sm:grid-cols-3">
            {CHOICES.map(({ to, icon: Icon, title, description, cta, tone }) => (
              <Card key={to} className="flex flex-col items-center gap-3 p-8 text-center">
                <div className="clay bg-card flex h-16 w-16 items-center justify-center rounded-full">
                  <Icon className={tone} size={30} strokeWidth={2.25} />
                </div>
                <h3 className="text-lg font-bold text-foreground">{title}</h3>
                <p className="text-sm text-muted-foreground">{description}</p>
                <Button className="mt-2 w-full" onClick={() => navigate(to)}>
                  {cta}
                </Button>
              </Card>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Button variant="secondary" onClick={() => navigate("/my-profile")}>
              Join as a player
            </Button>
            <Button variant="secondary" onClick={() => navigate("/my-matches")}>
              Matches I'm scoring
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
};
