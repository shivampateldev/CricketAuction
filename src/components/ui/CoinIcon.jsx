import coin from "../../assets/coin.png";
import { cn } from "../../lib/utils";

const SIZES = {
  xs: "h-4 w-4",
  sm: "h-5 w-5",
  md: "h-6 w-6",
  lg: "h-9 w-9",
  xl: "h-14 w-14",
};

// AuctionZone's currency icon (docs/coin.png) — one base asset (resized to
// 128x128 to keep it light), scaled per-context via Tailwind size utilities
// rather than shipping separate image files for every display size.
export const CoinIcon = ({ size = "sm", className, style }) => (
  <img src={coin} alt="" className={cn(SIZES[size], "inline-block shrink-0 object-contain", className)} style={style} />
);
