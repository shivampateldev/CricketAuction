import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff } from "lucide-react";
import {
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
} from "firebase/auth";
import { auth } from "../config/firebase";
import { useUiStore } from "../state/uiStore";
import { Card } from "../components/ui/Card";
import { Input, FormField } from "../components/ui/Input";
import { Button } from "../components/ui/Button";

const loginSchema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
});

const registerSchema = z.object({
  email: z.string().email("Enter a valid email"),
  name: z.string().min(1, "Your display name is required").max(120),
  password: z.string().min(6, "At least 6 characters"),
});

const firebaseErrorMessage = (code) => {
  const map = {
    "auth/invalid-credential": "Incorrect email or password",
    "auth/wrong-password": "Incorrect password",
    "auth/user-not-found": "No account with that email",
    "auth/email-already-in-use": "An account with that email already exists",
    "auth/too-many-requests": "Too many attempts — try again later",
    "auth/weak-password": "Password must be at least 6 characters",
    "auth/invalid-email": "Invalid email address",
    "auth/popup-closed-by-user": "Sign-in popup was closed",
    "auth/network-request-failed": "Network error — check your connection",
  };
  return map[code] ?? "Something went wrong — try again";
};

const PasswordInput = ({ autoComplete, placeholder, registration }) => {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input
        type={show ? "text" : "password"}
        autoComplete={autoComplete}
        placeholder={placeholder}
        className="pr-10"
        {...registration}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
        tabIndex={-1}
      >
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
};

const GoogleButton = ({ onClick, disabled }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className="clay flex w-full items-center justify-center gap-3 rounded-xl bg-card px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-50"
  >
    <svg viewBox="0 0 24 24" width="18" height="18" xmlns="http://www.w3.org/2000/svg">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
    </svg>
    Sign in with Google
  </button>
);

export const AuthGate = () => {
  const [tab, setTab] = useState("login");
  const [serverError, setServerError] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const { theme, toggleTheme } = useUiStore();

  const loginForm = useForm({ resolver: zodResolver(loginSchema) });
  const registerForm = useForm({ resolver: zodResolver(registerSchema) });

  const switchTab = (t) => {
    setTab(t);
    setServerError(null);
    setSuccessMessage(null);
  };

  useEffect(() => {
    getRedirectResult(auth).catch((err) => {
      if (err?.code && err.code !== "auth/popup-closed-by-user") {
        setServerError(firebaseErrorMessage(err.code));
      }
    });
  }, []);

  const handleGoogle = async () => {
    setServerError(null);
    setGoogleLoading(true);
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (err) {
      if (
        err.code === "auth/popup-blocked" ||
        err.code === "auth/cancelled-popup-request" ||
        err.code === "auth/operation-not-supported-in-this-environment"
      ) {
        await signInWithRedirect(auth, provider);
        return;
      }
      if (err.code !== "auth/popup-closed-by-user") {
        setServerError(firebaseErrorMessage(err.code));
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const onLogin = async ({ email, password }) => {
    setServerError(null);
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      if (!cred.user.emailVerified) {
        await signOut(auth);
        setServerError("Please verify your email first. Check your inbox for the verification link.");
        return;
      }
    } catch (err) {
      setServerError(firebaseErrorMessage(err.code));
    }
  };

  const onRegister = async ({ email, name, password }) => {
    setServerError(null);
    setSuccessMessage(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName: name });
      await sendEmailVerification(cred.user);
      await signOut(auth);
      setSuccessMessage("Account created! Check your email to verify, then sign in.");
      setTab("login");
    } catch (err) {
      setServerError(firebaseErrorMessage(err.code));
    }
  };

  const handleForgotPassword = async () => {
    const email = loginForm.getValues("email");
    if (!email) {
      setServerError("Enter your email above first, then click Forgot password");
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email);
      setSuccessMessage("Password reset email sent! Check your inbox.");
      setServerError(null);
    } catch (err) {
      setServerError(firebaseErrorMessage(err.code));
    }
  };

  return (
    <div className="relative flex min-h-svh flex-col items-center justify-center px-4">
      <button
        type="button"
        onClick={toggleTheme}
        aria-label="Toggle light/dark theme"
        className="clay bg-card absolute right-4 top-4 rounded-xl px-3 py-2 text-lg leading-none transition-colors sm:right-6 sm:top-6"
      >
        {theme === "dark" ? "☀️" : "🌙"}
      </button>

      <div className="mb-2 text-3xl font-extrabold text-foreground drop-shadow-[2px_3px_0_var(--clay-dark)]">
        AuctionZone
      </div>
      <p className="mb-8 text-sm text-muted-foreground">The live cricket auction platform</p>

      <Card className="w-full max-w-sm">
        {/* Tab switcher */}
        <div className="clay-inset mb-5 flex rounded-xl bg-muted p-1">
          <button
            type="button"
            onClick={() => switchTab("login")}
            className={`flex-1 rounded-lg py-1.5 text-sm font-semibold transition-all duration-150 ${
              tab === "login"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => switchTab("register")}
            className={`flex-1 rounded-lg py-1.5 text-sm font-semibold transition-all duration-150 ${
              tab === "register"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Create account
          </button>
        </div>

        {successMessage && (
          <div className="mb-4 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-600 dark:text-emerald-400">
            {successMessage}
          </div>
        )}

        <GoogleButton onClick={handleGoogle} disabled={googleLoading} />
        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-border" />
          <span className="text-xs text-muted-foreground">or</span>
          <div className="h-px flex-1 bg-border" />
        </div>

        {tab === "login" ? (
          <form key="login" onSubmit={loginForm.handleSubmit(onLogin)} className="flex flex-col gap-4">
            <FormField label="Email" error={loginForm.formState.errors.email?.message}>
              <Input
                autoFocus
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                {...loginForm.register("email")}
              />
            </FormField>
            <FormField label="Password" error={loginForm.formState.errors.password?.message}>
              <PasswordInput
                autoComplete="current-password"
                placeholder="••••••"
                registration={loginForm.register("password")}
              />
            </FormField>
            <button
              type="button"
              onClick={handleForgotPassword}
              className="self-end text-xs text-primary hover:underline"
            >
              Forgot password?
            </button>
            {serverError && <p className="text-sm text-destructive">{serverError}</p>}
            <Button type="submit" disabled={loginForm.formState.isSubmitting} className="w-full">
              {loginForm.formState.isSubmitting ? "Signing in…" : "Sign in"}
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              No account?{" "}
              <button type="button" onClick={() => switchTab("register")} className="text-primary underline">
                Create one
              </button>
            </p>
          </form>
        ) : (
          <form key="register" onSubmit={registerForm.handleSubmit(onRegister)} className="flex flex-col gap-4">
            <FormField label="Email" error={registerForm.formState.errors.email?.message}>
              <Input
                autoFocus
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                {...registerForm.register("email")}
              />
            </FormField>
            <FormField label="Display name" error={registerForm.formState.errors.name?.message}>
              <Input
                autoComplete="name"
                placeholder="e.g. Aditya Kumar"
                {...registerForm.register("name")}
              />
            </FormField>
            <FormField label="Password" error={registerForm.formState.errors.password?.message}>
              <PasswordInput
                autoComplete="new-password"
                placeholder="Min. 6 characters"
                registration={registerForm.register("password")}
              />
            </FormField>
            {serverError && <p className="text-sm text-destructive">{serverError}</p>}
            <Button type="submit" disabled={registerForm.formState.isSubmitting} className="w-full">
              {registerForm.formState.isSubmitting ? "Creating account…" : "Create account"}
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              Already have one?{" "}
              <button type="button" onClick={() => switchTab("login")} className="text-primary underline">
                Sign in
              </button>
            </p>
          </form>
        )}
      </Card>
    </div>
  );
};
