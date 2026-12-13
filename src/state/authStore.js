import { create } from "zustand";

// Access token held in memory only — never localStorage (Phase 1 §3.1 XSS
// reasoning, Phase 2 §5). Refresh token is an httpOnly cookie the browser
// manages automatically; this store never sees it.
export const useAuthStore = create((set) => ({
  user: null,
  accessToken: null,
  isBootstrapping: true,

  setSession: (user, accessToken) => set({ user, accessToken, isBootstrapping: false }),
  setAccessToken: (accessToken) => set({ accessToken }),
  setBootstrapped: () => set({ isBootstrapping: false }),
  clear: () => set({ user: null, accessToken: null, isBootstrapping: false }),
}));
