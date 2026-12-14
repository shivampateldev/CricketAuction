import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Volume2, VolumeX, Trophy } from "lucide-react";
import { useAuctionSocket } from "../hooks/useAuctionSocket";
import { useAuth } from "../hooks/useAuth";
import { useLiveAuctionStore } from "../state/liveAuctionStore";
import { useSoundEffects } from "../hooks/useSoundEffects";
import { auctionsApi } from "../services/auctions";
import { PlayerCenterStage } from "../features/live-auction/components/PlayerCenterStage";
import { TeamSidePanel } from "../features/live-auction/components/TeamSidePanel";
import { PlayerPickerPanel } from "../features/live-auction/components/PlayerPickerPanel";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Spinner } from "../components/ui/Spinner";
import { CurrencyAmount } from "../components/ui/CurrencyAmount";

export const LiveAuctionPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { placeBid, sendRtmDecision } = useAuctionSocket(id);
  const { muted, toggleMute } = useSoundEffects();

  const currentPlayer = useLiveAuctionStore((s) => s.currentPlayer);
  const lastBid = useLiveAuctionStore((s) => s.lastBid);
  const lastResult = useLiveAuctionStore((s) => s.lastResult);
  const auctionEnded = useLiveAuctionStore((s) => s.auctionEnded);
  const waitingForPick = useLiveAuctionStore((s) => s.waitingForPick);
  const rtmOffer = useLiveAuctionStore((s) => s.rtmOffer);

  const [bidError, setBidError] = useState(null);
  const [isBidding, setIsBidding] = useState(false);

  const { data } = useQuery({ queryKey: ["auction", id], queryFn: () => auctionsApi.get(id) });
  const { data: teamsData } = useQuery({ queryKey: ["teams", id], queryFn: () => auctionsApi.listTeams(id) });
  const { data: playersData } = useQuery({ queryKey: ["players", id], queryFn: () => auctionsApi.listPlayers(id) });

  const nextPlayerMutation = useMutation({ mutationFn: (playerId) => auctionsApi.nextPlayer(id, playerId) });

  useEffect(() => {
    // A sale is the only moment remainingPurse actually changes (deducted at
    // finalization, not per-bid — see budgetEngine.deduct), so the teams
    // query needs a refetch here too, not just players.
    if (lastResult) {
      queryClient.invalidateQueries({ queryKey: ["players", id] });
      queryClient.invalidateQueries({ queryKey: ["teams", id] });
    }
  }, [lastResult, id, queryClient]);

  const submitBid = async (amount) => {
    setBidError(null);
    const previousBid = useLiveAuctionStore.getState().lastBid;

    // Optimistic update — show the bid as accepted immediately so the UI feels
    // instant, since the real confirmation has to wait on a server round-trip
    // (row-locked DB transaction for correctness). Rolled back on rejection;
    // the authoritative "bid:accepted" broadcast overwrites this either way.
    useLiveAuctionStore.setState({
      lastBid: { amount, teamId: myTeam?.id, teamName: myTeam?.name },
    });
    setIsBidding(true);
    try {
      await placeBid(currentPlayer.id, amount);
    } catch (err) {
      useLiveAuctionStore.setState({ lastBid: previousBid });
      setBidError(err.message);
    } finally {
      setIsBidding(false);
    }
  };

  if (!data) return <Spinner />;

  const isAdmin = data.auction.myRole === "admin";
  const isTeamLeader = data.auction.myRole === "team_leader";
  const auctionName = data.auction.name;

  // basePrice arrives as a string (Prisma Decimal serializes via toJSON → string),
  // so this must be coerced to a number first or arithmetic silently string-concatenates.
  const currentBidValue = Number(lastBid?.amount ?? currentPlayer?.basePrice ?? 0);
  // Admin-configured "+X" buttons; fall back to sensible defaults for older
  // auctions created before quick-bids existed.
  const quickBids = data.auction.rules?.quickBids ?? [50, 100, 150];

  const teams = teamsData?.teams ?? [];
  const players = playersData?.players ?? [];
  // The on-block player's profile (with skills) comes from the players query,
  // which embeds it — the live socket payload doesn't carry skills (2.0 Module B).
  const currentSkillsProfile = players.find((p) => p.id === currentPlayer?.id)?.profile ?? null;
  const myTeam = teams.find((t) => t.leader?.id === user?.id);
  const soldPlayersByTeam = players.reduce((acc, p) => {
    if (p.status === "sold" && p.soldToTeamId) {
      (acc[p.soldToTeamId] ??= []).push(p);
    }
    return acc;
  }, {});
  const half = Math.ceil(teams.length / 2);
  const leftTeams = teams.slice(0, half);
  const rightTeams = teams.slice(half);

  const renderTeamPanel = (team) => (
    <TeamSidePanel
      key={team.id}
      team={team}
      isCurrentBidder={lastBid?.teamId === team.id}
      isMyTeam={team.leader?.id === user?.id}
      soldPlayers={soldPlayersByTeam[team.id] ?? []}
      biddingPlayer={currentPlayer}
    />
  );

  // Picker enabled when nobody is on block OR admin is waiting to pick
  const pickerEnabled = isAdmin && (!currentPlayer || waitingForPick);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      {/* Auction ended banner */}
      {auctionEnded && (
        <div className="clay bg-success/10 flex flex-col items-center gap-3 rounded-2xl p-5 text-center animate-float-in sm:flex-row sm:justify-between">
          <div className="flex items-center gap-2 font-bold text-success">
            <Trophy size={20} />
            Auction complete — all players settled!
          </div>
          <Button onClick={() => navigate(`/auction/${id}/results`)}>
            View final standings
          </Button>
        </div>
      )}

      <div className="flex w-full max-w-6xl flex-col gap-4 lg:grid lg:grid-cols-[260px_1fr_260px] lg:items-start lg:gap-6">
        <div className="order-2 flex flex-row gap-3 overflow-x-auto pb-1 lg:order-1 lg:flex-col lg:overflow-visible">
          {leftTeams.map(renderTeamPanel)}
        </div>

        <div className="order-1 flex flex-col items-center gap-4 lg:order-2">
          {/* Auction name + mute toggle */}
          <div className="flex w-full items-center justify-between">
            <h2 className="truncate text-sm font-bold text-foreground">{auctionName}</h2>
            <button
              onClick={toggleMute}
              className="clay bg-muted ml-2 shrink-0 rounded-xl p-2 text-muted-foreground transition-colors hover:text-foreground"
              title={muted ? "Unmute sounds" : "Mute sounds"}
            >
              {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
          </div>

          {rtmOffer && (
            <Card className="border-primary/40 bg-primary/10 mb-4 flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="text-sm font-bold text-foreground">
                  Right to Match (RTM) Available — {rtmOffer.rtmTeamName}
                </p>
                <p className="text-xs text-muted-foreground">
                  Match highest bid of <CurrencyAmount amount={rtmOffer.matchedAmount} />?
                </p>
              </div>
              {myTeam?.id === rtmOffer.rtmTeamId && (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => sendRtmDecision(rtmOffer.playerId, "exercise")}
                  >
                    Exercise RTM
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => sendRtmDecision(rtmOffer.playerId, "decline")}
                  >
                    Decline
                  </Button>
                </div>
              )}
            </Card>
          )}
          <PlayerCenterStage skillsProfile={currentSkillsProfile} />

          {isAdmin && (
            <PlayerPickerPanel
              players={players}
              onPick={(playerId) => nextPlayerMutation.mutate(playerId)}
              isPicking={nextPlayerMutation.isPending}
              disabled={!pickerEnabled}
            />
          )}

          {isTeamLeader && currentPlayer && (
            <Card className="w-full">
              <div className="mb-2 flex items-center gap-1 text-sm font-medium text-foreground">
                Tap to bid — current <CurrencyAmount amount={currentBidValue} size="xs" />
              </div>
              <div className="grid grid-cols-3 gap-3">
                {quickBids.map((inc) => (
                  <Button
                    key={inc}
                    type="button"
                    onClick={() => submitBid(currentBidValue + inc)}
                    disabled={isBidding || lastBid?.teamId === myTeam?.id}
                    className="flex-col gap-0.5 py-3"
                  >
                    <span className="text-base font-bold leading-none">+{inc}</span>
                    <span className="flex items-center gap-1 text-[11px] font-medium opacity-80">
                      <CurrencyAmount amount={currentBidValue + inc} size="xs" />
                    </span>
                  </Button>
                ))}
              </div>
              {lastBid?.teamId === myTeam?.id && (
                <p className="mt-2 text-xs font-medium text-muted-foreground">
                  Your team currently holds the highest bid.
                </p>
              )}
              {(() => {
                const rtmCardsLeft = myTeam?.rtmCardsRemaining ?? 1;
                const isPrevTeam = Boolean(currentPlayer?.previousTeamId && currentPlayer.previousTeamId === myTeam?.id);
                const hasOtherBid = Boolean(lastBid?.teamId && lastBid.teamId !== myTeam?.id);
                const canExerciseRtm = Boolean(currentPlayer?.rtmEligible && isPrevTeam && rtmCardsLeft > 0 && hasOtherBid);
                let rtmReason = null;
                if (rtmCardsLeft <= 0) rtmReason = "No RTM cards remaining.";
                else if (!isPrevTeam) rtmReason = "Not your previous-season player.";
                else if (!hasOtherBid) rtmReason = "Waiting for another team's highest bid.";
                return (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                    <span className="text-xs text-muted-foreground">
                      RTM Cards: <strong>{rtmCardsLeft}</strong>
                      {rtmReason ? ` · ${rtmReason}` : ""}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={!canExerciseRtm}
                      onClick={() => sendRtmDecision(currentPlayer.id, "exercise")}
                    >
                      Exercise RTM
                    </Button>
                  </div>
                );
              })()}
              {bidError && <p className="mt-2 text-sm text-destructive">{bidError}</p>}
            </Card>
          )}
        </div>

        <div className="order-3 flex flex-row gap-3 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
          {rightTeams.map(renderTeamPanel)}
        </div>
      </div>
    </div>
  );
};
