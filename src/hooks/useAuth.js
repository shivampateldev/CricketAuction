import { useEffect } from "react";
import { onIdTokenChanged, signOut } from "firebase/auth";
import { auth } from "../config/firebase";
import { useAuthStore } from "../state/authStore";
import { authApi } from "../services/auth";

export const useAuthBootstrap = () => {
  const setSession = useAuthStore((s) => s.setSession);
  const setAccessToken = useAuthStore((s) => s.setAccessToken);
  const setBootstrapped = useAuthStore((s) => s.setBootstrapped);
  const clear = useAuthStore((s) => s.clear);

  useEffect(() => {
    const unsubscribe = onIdTokenChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        try {
          const token = await firebaseUser.getIdToken();
          setAccessToken(token);
          const { user } = await authApi.me();
          setSession(user, token);
        } catch {
          clear();
        }
      } else {
        clear();
        setBootstrapped();
      }
    });

    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
};

export const useAuth = () => {
  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);
  const isBootstrapping = useAuthStore((s) => s.isBootstrapping);
  const clear = useAuthStore((s) => s.clear);

  const logout = async () => {
    await signOut(auth);
    clear();
  };

  return { user, accessToken, isAuthenticated: Boolean(user), isBootstrapping, logout };
};
