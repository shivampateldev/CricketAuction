import { cn } from "../../lib/utils";

export const Card = ({ className, ...props }) => (
  <div className={cn("clay bg-card rounded-3xl p-6", className)} {...props} />
);

export const Badge = ({ tone = "muted", className, ...props }) => {
  const tones = {
    muted: "bg-muted text-muted-foreground",
    primary: "bg-primary/15 text-primary",
    success: "bg-success/15 text-success",
    warning: "bg-warning/15 text-warning",
    destructive: "bg-destructive/15 text-destructive",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
};
