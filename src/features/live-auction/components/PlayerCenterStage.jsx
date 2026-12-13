import { User } from "lucide-react";
import { Card } from "../../../components/ui/Card";
import { CurrencyAmount } from "../../../components/ui/CurrencyAmount";
import { SkillBars } from "../../../components/ui/SkillBars";
import { CountdownRing } from "./CountdownRing";
import { ConfettiBurst } from "./ConfettiBurst";
import { useLiveAuctionStore } from "../../../state/liveAuctionStore";

// The auction's center stage.
// Different `key` values on each Card branch force React to remount the card
// on every state transition, triggering the CSS entrance animation afresh.
// skillsProfile (2.0 Module B) carries the on-block player's profile skills so
// leaders can judge who to bid on — sourced by the parent from the players query.
export const PlayerCenterStage = ({ skillsProfile }) => {
  const currentPlayer = useLiveAuctionStore((s) => s.currentPlayer);
  const lastBid = useLiveAuctionStore((s) => s.lastBid);
  const lastResult = useLiveAuctionStore((s) => s.lastResult);
  const waitingForPick = useLiveAuctionStore((s) => s.waitingForPick);

  if (lastResult) {
    const { outcome, player } = lastResult;
    const sold = outcome === "sold";
    return (
      <Card
        key="result"
        className="relative flex flex-col items-center gap-3 overflow-hidden p-8 text-center animate-player-enter"
      >
        {sold && <ConfettiBurst active />}
        <PlayerPhoto photoUrl={player.photoUrl} />
        <p
          className={`animate-sold-pop text-sm font-bold uppercase tracking-widest ${
            sold ? "text-success" : "text-muted-foreground"
          }`}
        >
          {sold ? "SOLD!" : "Unsold"}
        </p>
        <h2 className="text-3xl font-extrabold text-foreground">{player.name}</h2>
        {sold && (
          <CurrencyAmount amount={player.soldPrice} size="lg" className="text-2xl font-extrabold text-primary" />
        )}
      </Card>
    );
  }

  if (waitingForPick) {
    return (
      <Card key="waiting-for-pick" className="flex flex-col items-center gap-4 p-12 text-center animate-float-in">
        <div className="clay flex h-20 w-20 items-center justify-center rounded-full bg-muted text-4xl animate-ring-pulse">
          ⏳
        </div>
        <div>
          <p className="font-bold text-foreground">Admin is choosing the next player</p>
          <p className="mt-1 text-sm text-muted-foreground">Stand by…</p>
        </div>
      </Card>
    );
  }

  if (!currentPlayer) {
    return (
      <Card key="waiting" className="flex flex-col items-center gap-3 p-12 text-center text-muted-foreground">
        <PlayerPhoto photoUrl={null} />
        <p>Waiting for the next player…</p>
      </Card>
    );
  }

  const currentBidAmount = lastBid?.amount ?? currentPlayer.basePrice;
  const currentBidTeam = lastBid?.teamName;
  // key on the bid block causes it to remount (re-animating) on every new bid
  const bidKey = `${lastBid?.teamId ?? "base"}-${lastBid?.amount ?? currentPlayer.basePrice}`;

  return (
    <Card
      key={currentPlayer.id}
      className="flex flex-col items-center gap-4 p-8 text-center animate-player-enter"
    >
      <PlayerPhoto photoUrl={currentPlayer.photoUrl} />
      <div>
        <h2 className="text-3xl font-extrabold text-foreground">{currentPlayer.name}</h2>
        <p className="flex items-center justify-center gap-1 text-sm text-muted-foreground">
          Base price <CurrencyAmount amount={currentPlayer.basePrice} size="xs" />
        </p>
      </div>

      {skillsProfile && <SkillBars profile={skillsProfile} className="w-full max-w-xs" />}

      <div className="flex flex-col items-center gap-2 sm:flex-row sm:gap-6">
        <div key={bidKey} className="flex flex-col items-center gap-1 animate-bid-pop">
          <span className="text-xs uppercase tracking-wide text-muted-foreground">Current bid</span>
          <CurrencyAmount amount={currentBidAmount} size="xl" className="text-4xl font-extrabold text-primary" />
          {currentBidTeam && (
            <span className="text-sm font-semibold text-foreground">{currentBidTeam}</span>
          )}
        </div>
        <CountdownRing />
      </div>
    </Card>
  );
};

const PlayerPhoto = ({ photoUrl }) => (
  <div className="clay-inset flex h-32 w-32 items-center justify-center overflow-hidden rounded-full bg-muted sm:h-40 sm:w-40">
    {photoUrl ? (
      <img src={photoUrl} alt="" className="h-full w-full object-cover" />
    ) : (
      <User className="text-muted-foreground" size={56} />
    )}
  </div>
);
