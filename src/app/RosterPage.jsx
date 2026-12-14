import { useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Copy, Check, Users, Trash2 } from "lucide-react";
import { auctionsApi } from "../services/auctions";
import { FlowPageShell } from "../components/layout/FlowPageShell";
import { Card, Badge } from "../components/ui/Card";
import { Input } from "../components/ui/Input";
import { Button } from "../components/ui/Button";
import { Spinner } from "../components/ui/Spinner";
import { SKILLS } from "../lib/skills";
import { ExcelPlayerImport } from "../features/auction-setup/components/ExcelPlayerImport";

const isReady = (p) => !!(p && p.displayName && SKILLS.every(({ key }) => p[key] != null));

const CodeChip = ({ code }) => {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      title="Copy code"
      onClick={() => {
        navigator.clipboard?.writeText(code);
        setCopied(true);
        setTimeout(() => setCopied(false), 1200);
      }}
      className="clay-inset bg-muted inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-mono text-sm font-semibold tracking-wider text-foreground"
    >
      {code}
      {copied ? <Check size={13} className="text-success" /> : <Copy size={13} className="text-muted-foreground" />}
    </button>
  );
};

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

// The organizer's per-auction hub: share codes, price players who've joined,
// generate more codes, and publish (which finalizes the roster).
export const RosterPage = () => {
  const { auctionId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: aData } = useQuery({ queryKey: ["auction", auctionId], queryFn: () => auctionsApi.get(auctionId) });
  const { data: rData, isLoading } = useQuery({ queryKey: ["roster", auctionId], queryFn: () => auctionsApi.roster(auctionId) });
  const { data: tData } = useQuery({ queryKey: ["teams", auctionId], queryFn: () => auctionsApi.listTeams(auctionId) });

  const auction = aData?.auction;
  const slots = rData?.players ?? [];
  const teams = tData?.teams ?? [];

  const [moreCount, setMoreCount] = useState(4);
  const [setAllValue, setSetAllValue] = useState(100);
  const [pubErr, setPubErr] = useState(null);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["roster", auctionId] });
  const generateMore = useMutation({ mutationFn: () => auctionsApi.generateSlots(auctionId, Number(moreCount)), onSuccess: invalidate });
  const setAll = useMutation({
    mutationFn: async () => {
      for (const s of slots.filter((x) => x.profileId)) {
        await auctionsApi.updatePlayer(s.id, { basePrice: Number(setAllValue) });
      }
    },
    onSuccess: invalidate,
  });
  const removeSlot = useMutation({ mutationFn: (id) => auctionsApi.removePlayer(id), onSuccess: invalidate });
  const publish = useMutation({
    mutationFn: () => auctionsApi.publish(auctionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["auctions"] });
      navigate("/my-auctions");
    },
    onError: (e) => setPubErr(e.response?.data?.error?.message ?? "Could not publish"),
  });

  if (!auction) {
    return (
      <FlowPageShell title="Manage Roster" maxWidth="max-w-3xl">
        <Spinner />
      </FlowPageShell>
    );
  }

  const editable = auction.status === "draft";
  const readyCount = slots.filter((s) => s.profileId && isReady(s.profile) && s.basePrice != null).length;

  return (
    <FlowPageShell
      title="Manage Roster"
      subtitle={`"${auction.name}" — share codes, price players who've joined, then publish.`}
      maxWidth="max-w-3xl"
    >
      <ExcelPlayerImport auctionId={auctionId} onImported={invalidate} />
      <Card className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-foreground">Share codes</h3>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Badge tone="primary">Viewer</Badge>
          <CodeChip code={auction.joinCode} />
        </div>
        {teams.map((t) => (
          <div key={t.id} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="w-28 text-muted-foreground">{t.name} leader</span>
            <CodeChip code={t.joinCode} />
          </div>
        ))}
      </Card>

      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">Players — {slots.length} slot{slots.length === 1 ? "" : "s"}</h3>
        <span className="text-xs text-muted-foreground">{readyCount} ready &amp; priced</span>
      </div>

      {editable && (
        <Card className="flex flex-wrap items-center gap-3">
          <span className="text-xs text-muted-foreground">Set all base prices to</span>
          <Input type="number" min={0} step={10} value={setAllValue} onChange={(e) => setSetAllValue(e.target.value)} className="h-8 w-24 py-1" />
          <Button variant="secondary" onClick={() => setAll.mutate()} disabled={setAll.isPending}>
            Apply to joined
          </Button>
          <span className="mx-1 hidden h-5 w-px bg-border sm:block" />
          <span className="text-xs text-muted-foreground">Generate</span>
          <Input type="number" min={1} max={50} value={moreCount} onChange={(e) => setMoreCount(e.target.value)} className="h-8 w-16 py-1" />
          <Button variant="secondary" onClick={() => generateMore.mutate()} disabled={generateMore.isPending}>
            + codes
          </Button>
        </Card>
      )}

      {isLoading ? (
        <Spinner />
      ) : (
        <div className="flex flex-col gap-2">
          {slots.map((s) => {
            const claimed = !!s.profileId;
            const ready = claimed && isReady(s.profile);
            const tone = ready ? "success" : claimed ? "primary" : "muted";
            const label = ready ? "ready" : claimed ? "joining" : "open";
            return (
              <Card key={s.id} className="flex flex-wrap items-center gap-3 p-3">
                <div className="clay-inset flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted">
                  {s.profile?.photoUrl ? (
                    <img src={s.profile.photoUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <Users size={16} className="text-muted-foreground" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {s.profile?.displayName || <span className="text-muted-foreground">Open slot</span>}
                  </p>
                  <div className="mt-0.5 flex items-center gap-2">
                    <Badge tone={tone} className="text-[10px]">{label}</Badge>
                    {s.profile?.overallRating != null && (
                      <span className="text-[11px] text-muted-foreground">OVR {s.profile.overallRating}</span>
                    )}
                  </div>
                </div>
                {!claimed && <CodeChip code={s.claimCode} />}
                {claimed && editable && <BasePriceInput player={s} onSaved={invalidate} />}
                {editable && (
                  <button
                    type="button"
                    onClick={() => removeSlot.mutate(s.id)}
                    className="text-muted-foreground hover:text-destructive"
                    aria-label="Remove slot"
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {auction.status === "draft" ? (
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Publishing keeps the {readyCount} ready &amp; priced player{readyCount === 1 ? "" : "s"} and drops the rest.
          </p>
          <Button onClick={() => publish.mutate()} disabled={publish.isPending || readyCount < 1}>
            {publish.isPending ? "Publishing…" : "Publish auction"}
          </Button>
        </Card>
      ) : (
        <Card>
          <p className="text-sm text-muted-foreground">
            This auction is <span className="font-semibold text-foreground">{auction.status}</span>. Start it from{" "}
            <Link to="/my-auctions" className="text-primary underline">My Auctions</Link>.
          </p>
        </Card>
      )}
      {pubErr && <p className="text-sm text-destructive">{pubErr}</p>}
    </FlowPageShell>
  );
};
