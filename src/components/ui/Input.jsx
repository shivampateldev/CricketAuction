import { cn } from "../../lib/utils";

export const Input = ({ className, ...props }) => (
  <input
    className={cn(
      "clay-inset bg-muted w-full rounded-2xl px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground",
      "focus:outline-none focus:ring-2 focus:ring-primary",
      className,
    )}
    {...props}
  />
);

export const FormField = ({ label, error, children }) => (
  <label className="block text-left">
    <span className="mb-1.5 block text-sm font-semibold text-foreground">{label}</span>
    {children}
    {error && <span className="mt-1 block text-xs text-destructive">{error}</span>}
  </label>
);
