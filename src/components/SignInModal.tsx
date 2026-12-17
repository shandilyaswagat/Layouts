import { useContext, useEffect, useRef, useState } from "react";
import { Account, client } from "../lib/account";

export function SignInModal({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const user = useContext(Account);
  const [pending, setPending] = useState<"google" | "form" | null>(null);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  useEffect(() => {
    if (sent && user) onClose();
  }, [sent, user, onClose]);
  async function googleSignIn() {
    if (pending) return;
    setPending("google");
    setError("");
    try {
      if (!client) throw Error();
      const { error } = await client.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: location.origin + "/" },
      });
      if (error) throw error;
    } catch {
      setError("Could not start Google sign-in. Try again or use email.");
    } finally {
      setPending(null);
    }
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    setError("");
    setPending("form");
    try {
      if (!client) throw Error();
      if (user) {
        const { error } = await client.auth.signOut({ scope: "local" });
        if (error) throw error;
        onClose();
      } else {
        const email = String(new FormData(e.currentTarget).get("email")).trim();
        const { error } = await client.auth.signInWithOtp({
          email,
          options: { emailRedirectTo: location.origin + "/" },
        });
        if (error) throw error;
        setSent(true);
      }
    } catch (err) {
      setError(
        user
          ? "Sign out failed. Please retry."
          : err instanceof Error && "status" in err && err.status === 429
            ? "Too many requests. Please wait before trying again."
            : "Could not send the link. Check your email address and try again.",
      );
    } finally {
      setPending(null);
    }
  }
  return (
    <dialog
      className="modal modal-sm account-dialog"
      aria-labelledby="signin-title"
      ref={dialog}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) onClose();
      }}
    >
      <form onSubmit={submit}>
        <div className="modal-head">
          <div>
            <h3 id="signin-title">
              {user
                ? "Your Layoutss account"
                : sent
                  ? "Check your email"
                  : "Sign in to Layoutss"}
            </h3>
            <p>
              {user
                ? user.email
                : sent
                  ? "Open the link in this browser to return to the Layoutss homepage."
                  : "New to Layoutss? Your first sign-in creates your account."}
            </p>
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label="Close"
          >
            ×
          </button>
        </div>
        {!user && !sent && (
          <>
            <div className="login-options">
              <button
                className="google-login"
                type="button"
                disabled={!!pending}
                onClick={googleSignIn}
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 48 48"
                  aria-hidden="true"
                >
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.59-.15-3.12-.38-4.6H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.52-4.18 7.09-10.36 7.09-17.6Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59a14.5 14.5 0 0 1 0-9.18l-7.97-6.19a24.03 24.03 0 0 0 0 21.56Z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.9-5.86l-7.74-6c-2.15 1.45-4.92 2.36-8.16 2.36-6.26 0-11.57-4.22-13.47-9.91l-7.97 6.19C6.51 42.62 14.62 48 24 48Z"
                  />
                </svg>
                {pending === "google"
                  ? "Opening Google…"
                  : "Continue with Google"}
              </button>
              <div className="login-divider">or</div>
            </div>
            <label>
              Email address
              <input
                type="email"
                name="email"
                autoComplete="email"
                placeholder="you@example.com"
                required
              />
            </label>
          </>
        )}
        {user && (
          <p className="account-note">
            Signing out closes your current workspace. Save any changes first.
          </p>
        )}
        {error && (
          <p className="account-note" role="alert">
            {error}
          </p>
        )}
        <div className="modal-foot">
          {sent && !user ? (
            <button type="button" className="btn-solid" onClick={onClose}>
              Done
            </button>
          ) : (
            <button type="submit" className="btn-solid" disabled={!!pending}>
              {pending === "form"
                ? "Please wait…"
                : user
                  ? "Sign out"
                  : "Email me a sign-in link"}
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}
