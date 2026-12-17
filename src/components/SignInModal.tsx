import { useContext, useEffect, useRef, useState } from "react";
import { Account, client } from "../lib/account";

export function SignInModal({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const user = useContext(Account);
  const [pending, setPending] = useState(false);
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
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    setError("");
    setPending(true);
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
      setPending(false);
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
                  : "We’ll email you a sign-in link. If you’re new to Layoutss, opening it creates your account."}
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
            <button type="submit" className="btn-solid" disabled={pending}>
              {pending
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
