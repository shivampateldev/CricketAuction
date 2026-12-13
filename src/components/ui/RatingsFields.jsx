import { SKILLS } from "../../lib/skills";

// Six 0–10 cricket-skill sliders. Controlled — the parent owns the ratings
// object (a plain map of skill key → number). Used for both player self-rating
// and the admin escape-hatch "rate on behalf" panel.
export const RatingsFields = ({ value, onChange }) => (
  <div className="flex flex-col gap-3">
    {SKILLS.map(({ key, label }) => (
      <div key={key} className="flex items-center gap-3">
        <span className="w-28 shrink-0 text-sm font-medium text-foreground">{label}</span>
        <input
          type="range"
          min={0}
          max={10}
          step={1}
          value={value[key] ?? 0}
          onChange={(e) => onChange({ ...value, [key]: Number(e.target.value) })}
          className="h-2 flex-1 cursor-pointer accent-primary"
        />
        <span className="clay-inset bg-muted w-9 shrink-0 rounded-lg py-0.5 text-center text-sm font-bold tabular-nums text-foreground">
          {value[key] ?? 0}
        </span>
      </div>
    ))}
  </div>
);
