import { cn } from "../../lib/utils";

export const Spinner = ({ className }) => (
  <div
    className={cn("h-5 w-5 animate-spin rounded-full border-2 border-border border-t-primary", className)}
    role="status"
    aria-label="Loading"
  />
);

export const FullPageSpinner = () => (
  <div className="flex h-screen items-center justify-center">
    <Spinner className="h-8 w-8" />
  </div>
);
