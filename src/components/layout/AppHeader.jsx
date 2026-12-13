import { Link } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { useUiStore } from "../../state/uiStore";
import { Button } from "../ui/Button";

export const AppHeader = () => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useUiStore();

  return (
    <div className="sticky top-4 z-10 mx-4 mt-4 flex items-center justify-end gap-2 sm:mx-6 sm:gap-3">
      <Link to="/my-profile">
        <Button variant="secondary">My Profile</Button>
      </Link>
      <Link to="/my-auctions">
        <Button variant="secondary">My Auctions</Button>
      </Link>
      <Button variant="ghost" onClick={toggleTheme} aria-label="Toggle theme">
        {theme === "dark" ? "☀️" : "🌙"}
      </Button>
      <span className="hidden text-sm text-muted-foreground sm:inline">{user?.name}</span>
      <Button variant="secondary" onClick={logout}>
        Log out
      </Button>
    </div>
  );
};
