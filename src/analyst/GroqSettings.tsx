import { useState } from "react";
import { ShieldCheck } from "lucide-react";

type Props = { enabled: boolean; busy: boolean; change: (key: string) => void };

export function GroqSettings({ enabled, busy, change }: Props) {
  const [editing, edit] = useState(false);
  if (!editing)
    return (
      <div className="privacy">
        <ShieldCheck />
        {enabled ? "Groq · Local calculations" : "Local · Questions stay here"}
        <button
          type="button"
          disabled={busy}
          onClick={() => (enabled ? change("") : edit(true))}
        >
          {enabled ? "Disconnect" : "Use Groq"}
        </button>
      </div>
    );
  return (
    <form
      className="groqSettings"
      onSubmit={(e) => {
        e.preventDefault();
        const input = e.currentTarget.elements.namedItem(
          "token",
        ) as HTMLInputElement;
        change(input.value);
        input.value = "";
        edit(false);
      }}
    >
      <label htmlFor="groq-token">Your Groq API key</label>
      <p>
        Each question, column names, types and prior calculation settings go
        through Layoutss to Groq. Rows stay here. Avoid sensitive questions and
        headers.
      </p>
      <p>
        Your key goes through Layoutss to Groq and is forgotten when you
        disconnect or close this chat. Your account limits and charges apply.
      </p>
      <input
        autoFocus
        required
        id="groq-token"
        name="token"
        type="password"
        autoComplete="off"
        pattern={"gsk_[a-zA-Z0-9_\\-]{12,200}"}
        title="Enter a Groq key starting with gsk_"
        placeholder="gsk_…"
      />
      <div>
        <a
          href="https://console.groq.com/keys"
          target="_blank"
          rel="noreferrer"
        >
          Get a key
        </a>
        <button type="button" className="btn" onClick={() => edit(false)}>
          Cancel
        </button>
        <button type="submit" className="btn dark" disabled={busy}>
          Use Groq
        </button>
      </div>
    </form>
  );
}
