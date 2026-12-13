import { create } from "zustand";

const getInitialTheme = () => {
  if (typeof window === "undefined") return "dark";
  // Dark is the default for first-time visitors; a previously saved choice
  // still wins.
  const theme = localStorage.getItem("auctionzone-theme") ?? "dark";
  // Applied synchronously here (module load, before first paint) — toggleTheme
  // alone only handles the class on subsequent toggles, not the initial load.
  document.documentElement.classList.toggle("dark", theme === "dark");
  return theme;
};

// Theme preference isn't sensitive (unlike auth tokens), so localStorage is fine here (Phase 2 §7).
export const useUiStore = create((set, get) => ({
  theme: getInitialTheme(),

  toggleTheme: () => {
    const next = get().theme === "dark" ? "light" : "dark";
    localStorage.setItem("auctionzone-theme", next);
    document.documentElement.classList.toggle("dark", next === "dark");
    set({ theme: next });
  },
}));
