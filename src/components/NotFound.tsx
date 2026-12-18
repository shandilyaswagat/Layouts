import { Link } from "./Link";

export function NotFound({ navigate }: { navigate: (to: string) => void }) {
  return (
    <section className="shell page-soon">
      <h1>Page not found</h1>
      <p>This link may be outdated. Find a layout in the library or return home.</p>
      <div className="hero-actions" style={{ marginTop: 34 }}>
        <Link to="/layouts" navigate={navigate} className="btn-solid">
          Browse the library
        </Link>
        <Link to="/" navigate={navigate} className="btn-quiet">
          Back home
        </Link>
      </div>
    </section>
  );
}
