import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...inputs) => twMerge(clsx(inputs));

// Auction currency is the coin icon, not a real-world currency symbol — this
// formats just the number (grouped), paired with <CurrencyAmount> for display.
export const formatCoins = (amount) =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Number(amount ?? 0));
