// The six cricket skills every player profile rates 0–10 (2.0 Module A).
// Shared across the rating controls, skill bars, and roster views so the set
// and labels never drift.
export const SKILLS = [
  { key: "battingSkill", label: "Batting" },
  { key: "bowlingSkill", label: "Bowling" },
  { key: "fieldingSkill", label: "Fielding" },
  { key: "keepingSkill", label: "Wicket-keeping" },
  { key: "fitnessSkill", label: "Fitness" },
  { key: "captaincySkill", label: "Captaincy" },
];

// A sensible mid-scale starting point for a fresh rating form.
export const buildRatings = (source) =>
  Object.fromEntries(SKILLS.map(({ key }) => [key, Number(source?.[key] ?? 5)]));

export const computeOverall = (ratings) => {
  const values = SKILLS.map(({ key }) => Number(ratings?.[key] ?? 0));
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
};
