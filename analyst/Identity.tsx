import { Moon, Sun } from "lucide-react";
import { useTheme } from "../src/lib/theme";

export function Brand() {
  const { accentName, cycleAccent } = useTheme();
  const label = "Accent: " + accentName + ". Click to change.";
  return (
    <div className="brand">
      <button className="brand-mark" aria-label={label} title={label} onClick={cycleAccent}>
        <i /><i /><i />
      </button>
      <a className="brand-name" href="/" aria-label="Back to Layoutss">Layoutss</a>
    </div>
  );
}

export function ThemeButton() {
  const { dark, toggle } = useTheme();
  return (
    <button className="theme-toggle" aria-label="Dark mode" aria-pressed={dark}
      title={dark ? "Use light mode" : "Use dark mode"} onClick={toggle}>
      {dark ? <Moon /> : <Sun />}
    </button>
  );
}
