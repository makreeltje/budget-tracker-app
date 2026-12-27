import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import type { AuthOptions, User } from "../lib/types";
import { Button, ErrorBanner, Skeleton, TextField } from "../components/ui";
import logo from "../assets/logo.png";

export default function Login() {
  const queryClient = useQueryClient();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const { data: options, isLoading } = useQuery({
    queryKey: ["auth-options"],
    queryFn: () => api.get<AuthOptions>("/api/auth/options"),
  });

  const submit = useMutation({
    mutationFn: (mode: "login" | "bootstrap") =>
      api.post<User>(`/api/auth/${mode}`, { username, password }),
    onSuccess: (user) => queryClient.setQueryData(["me"], user),
  });

  if (isLoading || !options) return <Skeleton width="100%" height={320} />;
  const mode = options.needs_bootstrap ? "bootstrap" : "login";

  return (
    <div className="flex min-h-full items-center justify-center p-4">
      {/* `bt-card`, which is what the system uses for one *thing* on a surface - here
          the one panel the screen consists of. */}
      <div className="bt-card w-full max-w-sm" style={{ padding: "var(--space-6)" }}>
        <h1>
          <img src={logo} alt="Budget Tracker" className="mx-auto h-24 w-auto object-contain" />
        </h1>
        <p className="mt-4 text-center body-sm text-ink-muted">
          {mode === "bootstrap"
            ? "Nog geen account: kies een gebruikersnaam en wachtwoord."
            : "Log in om verder te gaan."}
        </p>

        {options.oidc_enabled && (
          <>
            {/* The button's own classes rather than a hand-painted accent block, so
                SSO looks like every other primary action in the app. */}
            <a
              className="bt-btn bt-btn--primary bt-btn--full mt-5"
              href="/api/auth/oidc/login"
            >
              Inloggen met SSO
            </a>
            {options.local_enabled && (
              <div className="my-4 flex items-center gap-3 caption text-ink-muted">
                <span className="h-px flex-1 bg-border-default" />
                of
                <span className="h-px flex-1 bg-border-default" />
              </div>
            )}
          </>
        )}

        {options.local_enabled && (
          <form
            className="mt-4 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              submit.mutate(mode);
            }}
          >
            <TextField
              label="Gebruikersnaam"
              value={username}
              autoComplete="username"
              onChange={(event) => setUsername(event.target.value)}
              required
            />
            <TextField
              label="Wachtwoord"
              type="password"
              value={password}
              autoComplete={mode === "bootstrap" ? "new-password" : "current-password"}
              onChange={(event) => setPassword(event.target.value)}
              minLength={mode === "bootstrap" ? 8 : undefined}
              help={mode === "bootstrap" ? "Minimaal 8 tekens." : undefined}
              required
            />
            <ErrorBanner error={submit.error} />
            <Button type="submit" variant="primary" className="bt-btn--full" disabled={submit.isPending}>
              {mode === "bootstrap" ? "Account aanmaken" : "Inloggen"}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
