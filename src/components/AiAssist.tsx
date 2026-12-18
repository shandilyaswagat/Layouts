import { PALETTES } from "../data/palettes";

const INK = PALETTES.find((p) => p.name === "Ink")!;

export function AiAssist() {
  return (
    <section id="ai" className="shell ai-wrap">
      <div className="ai-card reveal">
        <div>
          <h2>AI assist preview</h2>
          <p>
            AI assist is in development. This example shows how it could help you plan a weekly sales report.
          </p>
          <ul className="ai-list">
            <li><i />Layout picked from your metric count and audience</li>
            <li><i />Palette matched to your brand colour</li>
            <li><i />Chart-type guidance per tile, with reasoning</li>
          </ul>
        </div>

        <div className="chat" aria-label="Example conversation" role="group">
          <div className="msg me">
            Weekly sales report in Power BI for regional managers. 5 KPIs.
          </div>
          <div className="msg">
            Start with <strong>Revenue overview</strong>. Give revenue the full width and put the other four metrics in a row below it.
            <div className="msg-swatches">
              {INK.colors.slice(0, 5).map((hex) => (
                <i key={hex} style={{ background: hex }} />
              ))}
            </div>
            <div className="msg-pal mono">{INK.name} palette</div>
          </div>
          <div className="msg me">
            Will it still read on a projector at the back of the room?
          </div>
          <div className="msg">
            Switch to <strong>Slate</strong> for the stronger contrast, set KPI labels at
            16px and drop the sparkline row. Four large tiles beat six small ones at that
            distance.
          </div>

        </div>
      </div>
    </section>
  );
}
