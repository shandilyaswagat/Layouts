import { Link } from "./Link";
import { HeroMock } from "./HeroMock";

export function Hero({ navigate }: { navigate: (to: string) => void }) {
  return (
    <section id="top" className="shell hero">
      <h1>Dashboard layouts<br />and colour palettes</h1>

      <p className="hero-lede">
        Preview a layout for Power BI, Tableau, Excel or the web, then copy the colours for your charts.
      </p>

      <div className="hero-actions">
        <a href="#layouts" className="btn-solid">Explore the library</a>
        <a href="#ai" className="btn-quiet">Preview AI assist</a>
      </div>

      <p className="hero-note"><Link to="/analyst" navigate={navigate}>Explore your data with TheAnalyst</Link></p>

      <HeroMock />
    </section>
  );
}
