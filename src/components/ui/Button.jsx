import { cn } from "../../lib/utils";

const VARIANTS = {
  primary: "bg-button-primary-bg text-white",
  secondary: "bg-muted text-foreground",
  destructive: "bg-destructive text-destructive-foreground",
  ghost: "bg-transparent text-foreground shadow-none border-none",
};

export const Button = ({ variant = "primary", className, disabled, ...props }) => (
  <button
    disabled={disabled}
    className={cn(
      "clay clay-pressable inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-semibold",
      "disabled:opacity-50 disabled:cursor-not-allowed disabled:active:translate-y-0 disabled:active:shadow-none",
      VARIANTS[variant],
      className,
    )}
    {...props}
  />
);
