import { User } from "lucide-react";
import { Card } from "../../../components/ui/Card";
import { CurrencyAmount } from "../../../components/ui/CurrencyAmount";
import { cn } from "../../../lib/utils";

// Grid of pending players for the admin to choose who goes on block next.
// Disabled (grayed, unclickable) while a player is already on block so the
// admin can still see the remaining queue without accidentally triggering one.
export const PlayerPickerPanel = ({ players, onPick, isPicking, disabled }) => {
  const pending = players.filter((p) => p.status === "pending");

  return (
    <Card className="w-full">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          {disabled ? "Player queue" : "Pick next player"}
        </h3>
        {pending.length > 0 && (
          <span className="clay bg-muted rounded-lg px-2 py-0.5 text-xs font-semibold text-muted-foreground">
            {pending.length} left
          </span>
        )}
      </div>

      {pending.length === 0 ? (
        <p className="py-2 text-center text-sm text-muted-foreground">No players remaining</p>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
          {pending.map((player) => (
            <button
              key={player.id}
              onClick={() => onPick(player.id)}
              disabled={disabled || isPicking}
              className={cn(
                "clay bg-muted flex flex-col items-center gap-1.5 rounded-2xl p-3 text-center transition-all duration-150",
                !disabled && !isPicking && "cursor-pointer hover:bg-card hover:scale-[1.03]",
                (disabled || isPicking) && "cursor-default opacity-60",
              )}
            >
              <div className="clay-inset flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-background">
                {player.photoUrl ? (
                  <img src={player.photoUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <User className="text-muted-foreground" size={16} />
                )}
              </div>
              <p className="w-full truncate text-xs font-semibold leading-tight text-foreground">{player.name}</p>
              <CurrencyAmount amount={player.basePrice} size="xs" className="text-[11px]" />
            </button>
          ))}
        </div>
      )}
    </Card>
  );
};
