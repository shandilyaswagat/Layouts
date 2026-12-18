import { Link } from "./Link";

export function AiAssistPage({ navigate }: { navigate: (to: string) => void }) {
  return (
    <section className="shell page-soon">
      <Link to="/" navigate={navigate} className="back-link">
        ← Home
      </Link>
      <h1>AI assist</h1>
      <p>
        AI assist is in development. It will suggest layouts and charts based on your data and who will read the report. You can already explore spreadsheets in TheAnalyst.
      </p>

      <ul className="soon-list">
        <li><i />Layout picked from your metric count and audience</li>
        <li><i />Palette matched to your brand colour</li>
        <li><i />Chart-type guidance per tile, with the reasoning</li>
        <li><i />Suggestions for your reporting tool</li>
      </ul>

      <div className="hero-actions" style={{ marginTop: 34 }}>
        <Link to="/layouts" navigate={navigate} className="btn-solid">
          Browse the library
        </Link>
        <Link to="/analyst" navigate={navigate} className="btn-quiet">
          Open TheAnalyst
        </Link>
      </div>
    </section>
  );
}
