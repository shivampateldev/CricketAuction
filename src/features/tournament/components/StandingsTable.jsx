import { Card } from "../../../components/ui/Card";

// Points table (2.0 Phase C2): P/W/L/T + points, ranked. Derived server-side.
export const StandingsTable = ({ standings }) => {
  if (!standings?.length) return null;
  return (
    <Card className="overflow-x-auto p-0">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-[11px] uppercase tracking-wide text-muted-foreground">
            <th className="px-4 py-2.5">#</th>
            <th className="px-2 py-2.5">Team</th>
            <th className="px-2 py-2.5 text-center">P</th>
            <th className="px-2 py-2.5 text-center">W</th>
            <th className="px-2 py-2.5 text-center">L</th>
            <th className="px-2 py-2.5 text-center">T</th>
            <th className="px-4 py-2.5 text-center">Pts</th>
          </tr>
        </thead>
        <tbody>
          {standings.map((row, i) => (
            <tr key={row.teamId} className="border-t border-border/60">
              <td className="px-4 py-2.5 text-muted-foreground">{i + 1}</td>
              <td className="px-2 py-2.5 font-semibold text-foreground">{row.name}</td>
              <td className="px-2 py-2.5 text-center tabular-nums">{row.played}</td>
              <td className="px-2 py-2.5 text-center tabular-nums">{row.won}</td>
              <td className="px-2 py-2.5 text-center tabular-nums">{row.lost}</td>
              <td className="px-2 py-2.5 text-center tabular-nums">{row.tied}</td>
              <td className="px-4 py-2.5 text-center font-bold text-primary tabular-nums">{row.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
};
