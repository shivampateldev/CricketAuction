import { Users } from "lucide-react";
import { Card, Badge } from "../../../components/ui/Card";
import { CurrencyAmount } from "../../../components/ui/CurrencyAmount";
import { cn } from "../../../lib/utils";

// One bought player — a compact card (smaller than the team card) with the
// player's photo, name, and the price they were sold for (their winning bid).
const RosterCard = ({ player }) => (
  <div
    title={player.name}
    className="clay-inset flex items-center gap-2 rounded-lg bg-muted/70 p-1.5"
  >
    <div className="h-7 w-7 shrink-0 overflow-hidden rounded-full bg-muted ring-1 ring-card">
      {player.photoUrl ? (
        <img src={player.photoUrl} alt="" className="h-full w-full object-cover" />
      ) : (
        <Users className="h-full w-full p-1 text-muted-foreground" />
      )}
    </div>
    <p className="min-w-0 flex-1 truncate text-[11px] font-semibold text-foreground">{player.name}</p>
    <CurrencyAmount amount={player.soldPrice} size="xs" className="shrink-0 text-[11px]" />
  </div>
);

// One team's rail card — captain photo + purse + squad roster.
// isCurrentBidder → green ring + tint + a "bidding on" strip for the player currently on the block
// isMyTeam        → blue ring + "You" badge (your own team as leader)
// soldPlayers     → players this team has already won, shown as a small avatar stack
export const TeamSidePanel = ({ team, isCurrentBidder, isMyTeam, soldPlayers = [], biddingPlayer }) => (
  <Card
    className={cn(
      "flex w-56 shrink-0 flex-col gap-2 p-3 transition-all duration-300 lg:w-full",
      isCurrentBidder
        ? "ring-2 ring-success ring-offset-2 ring-offset-background bg-success/5"
        : isMyTeam
          ? "ring-2 ring-primary ring-offset-2 ring-offset-background"
          : "",
    )}
  >
    <div className="flex items-center gap-3">
      <div className="clay-inset flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted">
        {team.leaderPhotoUrl ? (
          <img src={team.leaderPhotoUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <Users className="text-muted-foreground" size={20} />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="truncate text-sm font-bold text-foreground">{team.name}</p>
          {isMyTeam && (
            <Badge tone="primary" className="shrink-0 text-[10px]">You</Badge>
          )}
          {isCurrentBidder && (
            <Badge tone="success" className="shrink-0 text-[10px]">↑</Badge>
          )}
        </div>
        <p className="truncate text-xs text-muted-foreground">{team.leaderName}</p>
        <div className="mt-1 flex items-center justify-between">
          <CurrencyAmount amount={team.remainingPurse} size="xs" className="text-xs" />
          <span className="text-[11px] text-muted-foreground">{soldPlayers.length} bought</span>
        </div>
      </div>
    </div>

    {/* Live preview of the player this team is currently leading the bid on —
        moves here in real time as the highest bid changes, before the sale is final. */}
    {isCurrentBidder && biddingPlayer && (
      <div className="clay-inset flex items-center gap-2 rounded-xl bg-success/10 p-1.5 animate-float-in">
        <div className="h-7 w-7 shrink-0 overflow-hidden rounded-full bg-muted">
          {biddingPlayer.photoUrl ? (
            <img src={biddingPlayer.photoUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <Users className="h-full w-full p-1 text-muted-foreground" />
          )}
        </div>
        <span className="truncate text-xs font-semibold text-success">Bidding: {biddingPlayer.name}</span>
      </div>
    )}

    {soldPlayers.length > 0 && (
      <div className="flex flex-col gap-1.5">
        {soldPlayers.map((p) => (
          <RosterCard key={p.id} player={p} />
        ))}
      </div>
    )}
  </Card>
);
