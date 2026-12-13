import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { auctionsApi } from "../../../services/auctions";
import { Card, Badge } from "../../../components/ui/Card";
import { Button } from "../../../components/ui/Button";
import { Spinner } from "../../../components/ui/Spinner";
import { CurrencyAmount } from "../../../components/ui/CurrencyAmount";

const STATUS_TONE = {
  draft: "muted",
  ready: "primary",
  live: "success",
  paused: "warning",
  completed: "muted",
};

const LIFECYCLE_ACTIONS = {
  draft: [{ action: "publish", label: "Publish" }],
  ready: [{ action: "start", label: "Start auction" }],
  live: [
    { action: "pause", label: "Pause" },
    { action: "end", label: "End auction", variant: "destructive" },
  ],
  paused: [
    { action: "resume", label: "Resume" },
    { action: "end", label: "End auction", variant: "destructive" },
  ],
  completed: [],
};

// One row, expandable in place — "put all features in one UI": viewing,
// managing, and entering an auction all happen from this same dashboard
// without navigating to a separate page.
export const ExistingAuctionRow = ({ auction, isOwner }) => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState(false);

  const { data: teamsData, isLoading: teamsLoading } = useQuery({
    queryKey: ["teams", auction.id],
    queryFn: () => auctionsApi.listTeams(auction.id),
    enabled: expanded && isOwner,
  });

  const lifecycleMutation = useMutation({
    mutationFn: (action) => auctionsApi[action](auction.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["auctions"] });
      queryClient.invalidateQueries({ queryKey: ["auctions-joined"] });
    },
  });

  const role = isOwner ? "admin" : auction.myRole;

  return (
    <Card>
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between text-left"
      >
        <div>
          <h3 className="font-medium text-foreground">{auction.name}</h3>
          <p className="text-xs text-muted-foreground">Role: {role.replace("_", " ")}</p>
        </div>
        <Badge tone={STATUS_TONE[auction.status]}>{auction.status}</Badge>
      </button>

      {expanded && (
        <div className="mt-4 flex flex-col gap-3 border-t border-border pt-4">
          {isOwner ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="primary">Viewer code: {auction.joinCode}</Badge>
                {(auction.status === "draft" || auction.status === "ready") && (
                  <Button variant="secondary" onClick={() => navigate(`/auction/${auction.id}/roster`)}>
                    Manage roster
                  </Button>
                )}
                {LIFECYCLE_ACTIONS[auction.status]?.map(({ action, label, variant }) => (
                  <Button key={action} variant={variant} onClick={() => lifecycleMutation.mutate(action)}>
                    {label}
                  </Button>
                ))}
                {(auction.status === "live" || auction.status === "paused") && (
                  <Button variant="secondary" onClick={() => navigate(`/auction/${auction.id}/live`)}>
                    Open live control
                  </Button>
                )}
                {auction.status === "completed" && (
                  <Button variant="secondary" onClick={() => navigate(`/auction/${auction.id}/results`)}>
                    View results
                  </Button>
                )}
              </div>

              {teamsLoading ? (
                <Spinner />
              ) : (
                <ul className="flex flex-col gap-2">
                  {teamsData?.teams?.map((team) => (
                    <li key={team.id} className="clay-inset bg-muted flex items-center justify-between rounded-2xl px-4 py-2.5 text-sm">
                      <span className="flex items-center gap-2">
                        {team.leaderPhotoUrl && (
                          <img src={team.leaderPhotoUrl} alt="" className="h-7 w-7 rounded-full object-cover" />
                        )}
                        {team.name} <span className="text-muted-foreground">— leader: {team.leaderName}</span>
                        {team.leader && <span className="text-success"> (joined)</span>}
                      </span>
                      <span className="flex items-center gap-3">
                        <CurrencyAmount amount={team.remainingPurse} className="text-muted-foreground" />
                        <span className="font-mono font-semibold text-foreground">{team.joinCode}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <Button
              onClick={() =>
                navigate(auction.status === "completed" ? `/auction/${auction.id}/results` : `/auction/${auction.id}/live`)
              }
            >
              {auction.status === "completed" ? "View results" : "Enter auction"}
            </Button>
          )}
        </div>
      )}
    </Card>
  );
};
