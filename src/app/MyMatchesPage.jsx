import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Gauge, Radio } from "lucide-react";
import { matchesApi } from "../services/matches";
import { FlowPageShell } from "../components/layout/FlowPageShell";
import { Card, Badge } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Spinner } from "../components/ui/Spinner";

// A scorer's entry point — the matches they've been assigned to score (2.0 Phase C2).
export const MyMatchesPage = () => {
  const { data, isLoading } = useQuery({ queryKey: ["my-matches"], queryFn: () => matchesApi.assigned() });
  const matches = data?.matches ?? [];

  return (
    <FlowPageShell title="Matches I'm Scoring" subtitle="Matches an organizer has assigned you to score." maxWidth="max-w-2xl">
      {isLoading ? (
        <Spinner />
      ) : matches.length === 0 ? (
        <p className="text-sm text-muted-foreground">You haven't been assigned any matches yet.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {matches.map((m) => (
            <Card key={m.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <div>
                <p className="text-sm font-bold text-foreground">{m.teamA?.name} vs {m.teamB?.name}</p>
                <Badge tone={m.status === "live" ? "success" : m.status === "completed" ? "primary" : "muted"} className="mt-1 text-[10px]">
                  {m.status}
                </Badge>
                {m.resultText && <span className="ml-2 text-xs text-muted-foreground">{m.resultText}</span>}
              </div>
              <div className="flex gap-2">
                <Link to={`/match/${m.id}/score`}>
                  <Button variant="secondary" className="gap-1"><Gauge size={14} /> Score</Button>
                </Link>
                <Link to={`/match/${m.id}/live`}>
                  <Button className="gap-1"><Radio size={14} /> Watch</Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </FlowPageShell>
  );
};
