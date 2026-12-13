import { useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Radio, Gauge } from "lucide-react";
import { tournamentsApi } from "../services/tournaments";
import { matchesApi } from "../services/matches";
import { auctionsApi } from "../services/auctions";
import { FlowPageShell } from "../components/layout/FlowPageShell";
import { Card, Badge } from "../components/ui/Card";
import { Input, FormField } from "../components/ui/Input";
import { Button } from "../components/ui/Button";
import { Spinner } from "../components/ui/Spinner";
import { StandingsTable } from "../features/tournament/components/StandingsTable";

const TeamSelect = ({ teams, value, onChange, exclude, placeholder }) => (
  <select
    value={value}
    onChange={(e) => onChange(e.target.value)}
    className="clay-inset bg-muted rounded-xl px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
  >
    <option value="">{placeholder}</option>
    {teams.filter((t) => t.id !== exclude).map((t) => (
      <option key={t.id} value={t.id}>{t.name}</option>
    ))}
  </select>
);

const CreateTournament = ({ auctionId, onCreated }) => {
  const [name, setName] = useState("Season League");
  const [err, setErr] = useState(null);
  const m = useMutation({
    mutationFn: () => tournamentsApi.create(auctionId, name),
    onSuccess: onCreated,
    onError: (e) => setErr(e.response?.data?.error?.message ?? "Could not create tournament"),
  });
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold text-foreground">Start the match centre</h2>
      <p className="text-sm text-muted-foreground">Create a tournament for this event's teams, then add fixtures.</p>
      <FormField label="Tournament name">
        <Input value={name} onChange={(e) => setName(e.target.value)} />
      </FormField>
      {err && <p className="text-sm text-destructive">{err}</p>}
      <Button onClick={() => m.mutate()} disabled={m.isPending} className="self-start">
        {m.isPending ? "Creating…" : "Create tournament"}
      </Button>
    </Card>
  );
};

const AddFixture = ({ tournamentId, teams, onAdded }) => {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [err, setErr] = useState(null);
  const m = useMutation({
    mutationFn: () => tournamentsApi.createMatch(tournamentId, { teamAId: a, teamBId: b }),
    onSuccess: () => { setA(""); setB(""); onAdded(); },
    onError: (e) => setErr(e.response?.data?.error?.message ?? "Could not add fixture"),
  });
  const canAdd = a && b && a !== b;
  return (
    <Card className="flex flex-col gap-3">
      <p className="text-sm font-semibold text-foreground">Add a fixture</p>
      <div className="flex flex-wrap items-center gap-2">
        <TeamSelect teams={teams} value={a} onChange={setA} exclude={b} placeholder="Team A" />
        <span className="text-muted-foreground">vs</span>
        <TeamSelect teams={teams} value={b} onChange={setB} exclude={a} placeholder="Team B" />
        <Button onClick={() => m.mutate()} disabled={!canAdd || m.isPending}>
          {m.isPending ? "Adding…" : "Add"}
        </Button>
      </div>
      {err && <p className="text-sm text-destructive">{err}</p>}
    </Card>
  );
};

const AssignScorer = ({ matchId, currentScorer, onAssigned }) => {
  const [email, setEmail] = useState("");
  const [err, setErr] = useState(null);
  const m = useMutation({
    mutationFn: () => matchesApi.assignScorer(matchId, email.trim()),
    onSuccess: () => { setEmail(""); setErr(null); onAssigned(); },
    onError: (e) => setErr(e.response?.data?.error?.message ?? "Could not assign"),
  });
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-border/60 pt-2">
      <span className="text-xs text-muted-foreground">
        Scorer: {currentScorer ? <span className="font-semibold text-foreground">{currentScorer.email}</span> : "unassigned"}
      </span>
      <Input
        type="email"
        placeholder="scorer@email.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="h-8 w-40 py-1 text-xs"
      />
      <Button variant="secondary" disabled={!email.trim() || m.isPending} onClick={() => m.mutate()} className="px-3 py-1 text-xs">
        {m.isPending ? "…" : currentScorer ? "Reassign" : "Assign"}
      </Button>
      {err && <span className="text-xs text-destructive">{err}</span>}
    </div>
  );
};

export const TournamentPage = () => {
  const { auctionId } = useParams();
  const queryClient = useQueryClient();

  const { data: tData, isLoading } = useQuery({
    queryKey: ["tournament", auctionId],
    queryFn: () => tournamentsApi.byAuction(auctionId),
  });
  const tournament = tData?.tournament ?? null;

  const { data: teamsData } = useQuery({ queryKey: ["teams", auctionId], queryFn: () => auctionsApi.listTeams(auctionId) });
  const { data: detail } = useQuery({
    queryKey: ["tournament-detail", tournament?.id],
    queryFn: () => tournamentsApi.get(tournament.id),
    enabled: !!tournament?.id,
  });
  const { data: standingsData } = useQuery({
    queryKey: ["standings", tournament?.id],
    queryFn: () => tournamentsApi.standings(tournament.id),
    enabled: !!tournament?.id,
  });

  const teams = teamsData?.teams ?? [];
  const matches = detail?.tournament?.matches ?? [];
  const standings = standingsData?.standings ?? [];

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["tournament", auctionId] });
    if (tournament?.id) {
      queryClient.invalidateQueries({ queryKey: ["tournament-detail", tournament.id] });
      queryClient.invalidateQueries({ queryKey: ["standings", tournament.id] });
    }
  };

  return (
    <FlowPageShell
      title="Match Centre"
      subtitle="Run the post-auction tournament — add fixtures and score them live."
      maxWidth="max-w-2xl"
    >
      {isLoading ? (
        <Spinner />
      ) : !tournament ? (
        <CreateTournament auctionId={auctionId} onCreated={invalidateAll} />
      ) : (
        <div className="flex flex-col gap-5">
          <AddFixture tournamentId={tournament.id} teams={teams} onAdded={invalidateAll} />
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-foreground">Fixtures</h3>
            {matches.length === 0 ? (
              <p className="text-sm text-muted-foreground">No fixtures yet — add one above.</p>
            ) : (
              matches.map((m) => (
                <Card key={m.id} className="flex flex-col gap-1 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-foreground">{m.teamA?.name} vs {m.teamB?.name}</p>
                      <div className="mt-1 flex items-center gap-2">
                        <Badge tone={m.status === "live" ? "success" : m.status === "completed" ? "primary" : "muted"} className="text-[10px]">
                          {m.status}
                        </Badge>
                        {m.resultText && <span className="text-xs text-muted-foreground">{m.resultText}</span>}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Link to={`/match/${m.id}/score`}>
                        <Button variant="secondary" className="gap-1"><Gauge size={14} /> Score</Button>
                      </Link>
                      <Link to={`/match/${m.id}/live`}>
                        <Button className="gap-1"><Radio size={14} /> Watch</Button>
                      </Link>
                    </div>
                  </div>
                  {m.status !== "completed" && (
                    <AssignScorer matchId={m.id} currentScorer={m.scorer} onAssigned={invalidateAll} />
                  )}
                </Card>
              ))
            )}
          </div>

          {standings.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold text-foreground">Points table</h3>
              <StandingsTable standings={standings} />
            </div>
          )}
        </div>
      )}
    </FlowPageShell>
  );
};
