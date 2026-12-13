import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { FullPageSpinner } from "../components/ui/Spinner";

// Guards the live-auction/results routes. There's no /login to redirect to
// anymore — anyone without a session is sent to "/", which is itself the
// name-gate-or-dashboard (Phase: no-auth pivot). The real authorization check
// (is this user actually a participant in THIS auction) happens server-side.
export const RequireSession = () => {
  const { isAuthenticated, isBootstrapping } = useAuth();

  if (isBootstrapping) return <FullPageSpinner />;
  if (!isAuthenticated) return <Navigate to="/" replace />;

  return <Outlet />;
};
