import { useEffect } from "react";
import { useLiveAuctionStore } from "../../../state/liveAuctionStore";
import { cn } from "../../../lib/utils";

const RADIUS = 42;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

// Circular progress ring — color shifts green → amber → red as time runs out.
// At ≤3 s the ring pulses and the number shakes to signal urgency.
// `key={timerSeconds}` on the number span remounts it each tick, restarting
// the shake animation reliably without any JS timing logic.
export const CountdownRing = () => {
  const timerSeconds = useLiveAuctionStore((s) => s.timerSeconds);
  const totalSeconds = useLiveAuctionStore((s) => s.totalSeconds);
  const tickTimer = useLiveAuctionStore((s) => s.tickTimer);

  useEffect(() => {
    if (timerSeconds == null) return undefined;
    const interval = setInterval(tickTimer, 1000);
    return () => clearInterval(interval);
  }, [timerSeconds, tickTimer]);

  if (timerSeconds == null) return null;

  const fraction = totalSeconds ? timerSeconds / totalSeconds : 0;
  const offset = CIRCUMFERENCE * (1 - fraction);
  const urgent = timerSeconds <= 3 && timerSeconds > 0;
  const warning = timerSeconds <= 5 && timerSeconds > 3;
  const color = urgent ? "var(--destructive)" : warning ? "var(--warning)" : "var(--success)";

  return (
    <div
      className={cn(
        "relative flex h-28 w-28 items-center justify-center",
        urgent && "animate-ring-pulse",
      )}
      role="timer"
      aria-live="polite"
    >
      <svg viewBox="0 0 96 96" className="h-full w-full -rotate-90">
        <circle cx="48" cy="48" r={RADIUS} fill="none" stroke="var(--muted)" strokeWidth="8" />
        <circle
          cx="48"
          cy="48"
          r={RADIUS}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 1s linear, stroke 0.3s ease" }}
        />
      </svg>
      <span
        key={timerSeconds}
        className={cn(
          "absolute text-3xl font-extrabold tabular-nums",
          urgent ? "animate-shake text-destructive" : "text-foreground",
        )}
      >
        {timerSeconds}
      </span>
    </div>
  );
};
