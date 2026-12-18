import type { Layout } from "../data/layouts";
import type { Palette } from "../data/palettes";
import { PreviewGrid } from "./PreviewGrid";


/** The layout preview, framed like the dashboard on the home page. */
export function PreviewFrame({ layout, palette }: { layout: Layout; palette: Palette }) {
  return (
    <div className="pframe">
      <div className="pframe-bar">
        <span>{layout.platforms[0] ?? "Web"}</span>
        <span className="pframe-path">Sample data</span>
      </div>
      <div className="pframe-body">
        <PreviewGrid tiles={layout.tiles} palette={palette} />
      </div>
    </div>
  );
}
