import { Link } from "./Link";

export function Cta({ navigate }: { navigate: (to: string) => void }) {
  return (
    <section id="cta" className="shell cta">
      <h2 className="reveal">
        Have a spreadsheet ready?
      </h2>
      <p className="reveal">
        Import a CSV or Excel file to build a dashboard in TheAnalyst.
      </p>
      <div className="reveal cta-actions">
        <Link to="/layouts" navigate={navigate} className="btn-solid">
          Explore the library
        </Link>
        <Link to="/analyst#data" navigate={navigate} className="btn-quiet">Import a spreadsheet</Link>
      </div>
    </section>
  );
}
