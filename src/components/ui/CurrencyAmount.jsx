import { CoinIcon } from "./CoinIcon";
import { formatCoins } from "../../lib/utils";
import { cn } from "../../lib/utils";

// The standard way to display any purse/bid/price figure in the app —
// coin icon + grouped number, never a currency symbol.
export const CurrencyAmount = ({ amount, size = "sm", className, valueClassName }) => (
  <span className={cn("inline-flex items-center gap-1.5 font-semibold tabular-nums", className)}>
    <CoinIcon size={size} />
    <span className={valueClassName}>{formatCoins(amount)}</span>
  </span>
);
