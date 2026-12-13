import { SKILLS } from "../../lib/skills";
import { cn } from "../../lib/utils";

// Read-only display of a profile's six skills + overall rating. Reused on the
// live auction player cards in Phase B.
export const SkillBars = ({ profile, className }) => (
  <div className={cn("flex flex-col gap-1.5", className)}>
    {SKILLS.map(({ key, label }) => {
      const v = Number(profile?.[key] ?? 0);
      return (
        <div key={key} className="flex items-center gap-2">
          <span className="w-24 shrink-0 text-xs text-muted-foreground">{label}</span>
          <div className="clay-inset bg-muted h-2 flex-1 overflow-hidden rounded-full">
            <div className="h-full rounded-full bg-primary" style={{ width: `${v * 10}%` }} />
          </div>
          <span className="w-5 shrink-0 text-right text-xs font-semibold tabular-nums text-foreground">{v}</span>
        </div>
      );
    })}
    {profile?.overallRating != null && (
      <div className="mt-1 flex items-center justify-between border-t border-border/60 pt-1.5">
        <span className="text-xs font-semibold text-foreground">Overall</span>
        <span className="text-sm font-bold text-primary">{profile.overallRating}</span>
      </div>
    )}
  </div>
);
