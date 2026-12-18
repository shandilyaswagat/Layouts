import { PLATFORMS } from "../data/platforms";

export function Tools() {
  return (
    <section id="about" className="shell platforms">
      <p className="tools-label reveal">Supported platforms</p>
      <div className="tools-row reveal">
        {PLATFORMS.map((p) => (
          <span key={p.id} className="tool-pill">
            {p.name}
          </span>
        ))}
        <span className="tool-pill soon">More coming soon</span>
      </div>
    </section>
  );
}
