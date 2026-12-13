import { Card, Badge } from "../../../components/ui/Card";

// Shown immediately after creation — every code the organizer needs to
// distribute, in one place ("create auction should give join code for viewers").
export const CreatedAuctionCodes = ({ result }) => (
  <Card>
    <h2 className="mb-3 text-lg font-semibold text-foreground">"{result.auction.name}" is ready</h2>

    <div className="clay-inset bg-muted mb-4 flex flex-wrap items-center gap-2 rounded-2xl px-4 py-3">
      <Badge tone="primary">Viewer code</Badge>
      <span className="font-mono text-lg font-semibold tracking-wider text-foreground">
        {result.viewerJoinCode}
      </span>
      <span className="text-xs text-muted-foreground">— share for read-only watching</span>
    </div>

    <h3 className="mb-2 text-sm font-semibold text-foreground">Team leader codes</h3>
    <ul className="flex flex-col gap-2">
      {result.teams.map((team) => (
        <li key={team.id} className="clay-inset bg-muted flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-sm">
          <span className="flex items-center gap-2">
            {team.leaderPhotoUrl && (
              <img src={team.leaderPhotoUrl} alt="" className="h-7 w-7 rounded-full object-cover" />
            )}
            {team.name} <span className="text-muted-foreground">— leader: {team.leaderName}</span>
          </span>
          <span className="font-mono font-semibold tracking-wider text-foreground">{team.joinCode}</span>
        </li>
      ))}
    </ul>
  </Card>
);
