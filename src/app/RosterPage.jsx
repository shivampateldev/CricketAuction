import { useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { auctionsApi } from "../services/auctions";
import { FlowPageShell } from "../components/layout/FlowPageShell";
import { Card, Badge } from "../components/ui/Card";
import { Input } from "../components/ui/Input";
import { Button } from "../components/ui/Button";
import { Spinner } from "../components/ui/Spinner";
import { ExcelPlayerImport } from "../features/auction-setup/components/ExcelPlayerImport";

const BasePriceInput = ({ player, onSaved }) => {
  const [value, setValue] = useState(player.basePrice ?? "");
  const save = useMutation({
    mutationFn: () => auctionsApi.updatePlayer(player.id, { basePrice: Number(value) }),
    onSuccess: onSaved,
  });
  return (
    <Input
      type="number"
      min={0}
      step={10}
      value={value}
      placeholder="price"
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => {
        if (value !== "" && Number(value) !== Number(player.basePrice)) save.mutate();
      }}
      className="h-8 w-24 py-1"
    />
  );
};

export const RosterPage = () => {
  const { auctionId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: aData } = useQuery({ queryKey: ["auction", auctionId], queryFn: () => auctionsApi.get(auctionId) });
  const { data: pData, isLoading } = useQuery({
    queryKey: ["players", auctionId],
    queryFn: () => auctionsApi.listPlayers(auctionId),
  });

  const auction = aData?.auction;
  const players = (pData?.players ?? []).filter((p) => Boolean(p.name));

  const [pubErr, setPubErr] = useState(null);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["players", auctionId] });
    queryClient.invalidateQueries({ queryKey: ["auction", auctionId] });
  };

  const removePlayer = useMutation({
    mutationFn: (id) => auctionsApi.removePlayer(id),
    onSuccess: invalidate,
  });

  const publish = useMutation({
    mutationFn: () => auctionsApi.publish(auctionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["auctions"] });
      navigate("/my-auctions");
    },
    onError: (err) => setPubErr(err.response?.data?.message ?? err.message),
  });

  if (isLoading || !auction) {
    return (
      <FlowPageShell title="Manage Roster">
        <div className="flex justify-center py-16">
          <Spinner size={28} />
        </div>
      </FlowPageShell>
    );
  }

  return (
    <FlowPageShell
      title="Manage Roster"
      subtitle={`"${auction.name}" — upload your Excel/CSV player list and publish directly to the auction.`}
      maxWidth="max-w-3xl"
    >
      <ExcelPlayerImport auctionId={auctionId} onImported={invalidate} />

      <Card className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-foreground">
            Published Players ({players.length})
          </h3>
          <Badge>{auction.status}</Badge>
        </div>

        {players.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No players in this auction yet. Upload an Excel or CSV sheet above to populate the roster.
          </p>
        ) : (
          <div className="max-h-96 divide-y divide-border overflow-auto rounded-xl border border-border">
            {players.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-foreground">{p.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {p.metadata?.role || p.metadata?.category || "Player"}
                    {p.previousTeamKey ? ` · Prev: ${p.previousTeamKey}` : ""}
                    {p.rtmEligible ? " · RTM Eligible" : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <BasePriceInput player={p} onSaved={invalidate} />
                  <button
                    type="button"
                    aria-label={`Remove ${p.name}`}
                    onClick={() => removePlayer.mutate(p.id)}
                    className="rounded-lg p-1.5 text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {pubErr && (
        <div className="rounded-xl bg-destructive/15 px-3 py-2 text-xs font-medium text-destructive">
          {pubErr}
        </div>
      )}

      <div className="flex items-center justify-between">
        <Link to="/my-auctions">
          <Button type="button" variant="secondary">
            Back to My Auctions
          </Button>
        </Link>
        {auction.status === "draft" && (
          <Button
            type="button"
            disabled={players.length === 0 || publish.isPending}
            onClick={() => publish.mutate()}
          >
            {publish.isPending ? "Publishing..." : "Publish Auction"}
          </Button>
        )}
      </div>
    </FlowPageShell>
  );
};
