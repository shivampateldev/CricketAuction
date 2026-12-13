import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { User, Users, Trophy, ArrowLeft } from "lucide-react";
import { auctionsApi } from "../services/auctions";
import { Card, Badge } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Spinner } from "../components/ui/Spinner";
import { CurrencyAmount } from "../components/ui/CurrencyAmount";

const MEDALS = ["🥇", "🥈", "🥉"];

export const ResultsPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data, isLoading } = useQuery({
    queryKey: ["results", id],
    queryFn: () => auctionsApi.results(id),
  });

  if (isLoading) return <Spinner />;
  if (!data) return null;

  const { teams = [], unsoldPlayers = [], auctionName } = data;

  const totalSold = teams.reduce((acc, t) => acc + (t.playersBought?.length ?? 0), 0);
  const totalSpent = teams.reduce((acc, t) => acc + (Number(t.startingPurse) - Number(t.remainingPurse)), 0);
  const avgPrice = totalSold > 0 ? Math.round(totalSpent / totalSold) : 0;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col items-center gap-2 text-center">
        <div className="clay flex h-16 w-16 items-center justify-center rounded-full bg-warning/20 text-3xl">
          🏆
        </div>
        <Badge tone="success" className="px-3 py-1 text-sm">Auction Complete</Badge>
        <h1 className="text-3xl font-extrabold text-foreground">{auctionName ?? "Final Standings"}</h1>
        <Button className="mt-2" onClick={() => navigate(`/auction/${id}/tournament`)}>
          <Trophy size={16} className="mr-1.5" /> Go to Match Centre
        </Button>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Players sold", value: totalSold },
          { label: "Total spent", value: <CurrencyAmount amount={totalSpent} size="sm" /> },
          { label: "Avg price", value: <CurrencyAmount amount={avgPrice} size="sm" /> },
        ].map(({ label, value }) => (
          <Card key={label} className="flex flex-col items-center gap-1 p-4 text-center">
            <div className="text-xl font-extrabold text-primary">{value}</div>
            <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</div>
          </Card>
        ))}
      </div>

      {/* Team standings */}
      <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Team standings</h2>

      {teams.map((team, i) => {
        const spent = Number(team.startingPurse) - Number(team.remainingPurse);
        const spentPct = Number(team.startingPurse) > 0 ? (spent / Number(team.startingPurse)) * 100 : 0;
        const medal = MEDALS[i] ?? null;

        return (
          <Card key={team.id} className="flex flex-col gap-4">
            {/* Team header row */}
            <div className="flex items-center gap-4">
              <div className="clay-inset flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted">
                {team.leaderPhotoUrl ? (
                  <img src={team.leaderPhotoUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <Users size={22} className="text-muted-foreground" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {medal && <span className="text-xl leading-none">{medal}</span>}
                  <h3 className="truncate text-base font-bold text-foreground">{team.name}</h3>
                  <span className="text-xs text-muted-foreground">({team.leaderName})</span>
                </div>

                {/* Spend bar */}
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-all duration-700"
                    style={{ width: `${Math.min(spentPct, 100)}%` }}
                  />
                </div>
                <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
                  <span>
                    Spent: <span className="font-semibold text-foreground">
                      <CurrencyAmount amount={spent} size="xs" />
                    </span>
                  </span>
                  <span>
                    Left: <span className="font-semibold text-foreground">
                      <CurrencyAmount amount={team.remainingPurse} size="xs" />
                    </span>
                  </span>
                </div>
              </div>

              <Badge tone="primary" className="shrink-0">
                {team.playersBought?.length ?? 0} players
              </Badge>
            </div>

            {/* Player roster */}
            {team.playersBought?.length > 0 && (
              <div className="flex flex-col gap-2 border-t border-border pt-3">
                {team.playersBought.map((player) => (
                  <div key={player.id} className="flex items-center gap-3">
                    <div className="clay-inset flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted">
                      {player.photoUrl ? (
                        <img src={player.photoUrl} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <User size={12} className="text-muted-foreground" />
                      )}
                    </div>
                    <span className="flex-1 text-sm text-foreground">{player.name}</span>
                    <CurrencyAmount
                      amount={player.soldPrice}
                      size="xs"
                      className="text-sm font-semibold text-primary"
                    />
                  </div>
                ))}
              </div>
            )}
          </Card>
        );
      })}

      {/* Unsold players */}
      {unsoldPlayers.length > 0 && (
        <>
          <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Unsold players ({unsoldPlayers.length})
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {unsoldPlayers.map((player) => (
              <Card key={player.id} className="flex flex-col items-center gap-2 p-4 text-center opacity-60">
                <div className="clay-inset flex h-12 w-12 items-center justify-center overflow-hidden rounded-full bg-muted">
                  {player.photoUrl ? (
                    <img src={player.photoUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <User size={18} className="text-muted-foreground" />
                  )}
                </div>
                <p className="text-xs font-semibold text-foreground">{player.name}</p>
                <CurrencyAmount amount={player.basePrice} size="xs" className="text-xs text-muted-foreground" />
              </Card>
            ))}
          </div>
        </>
      )}

      {/* Back button */}
      <Button variant="secondary" className="self-start" onClick={() => navigate("/my-auctions")}>
        <ArrowLeft size={15} className="mr-1.5" />
        My auctions
      </Button>
    </div>
  );
};
