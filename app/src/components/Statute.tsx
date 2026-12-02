import { CLAUSES, type LawContext } from "@/lib/law";
export function Statute({
  law,
  compact = false,
}: {
  law: LawContext;
  compact?: boolean;
}) {
  return (
    <ol className={`statute${compact ? " is-compact" : ""}`}>
      {CLAUSES.map((c) => (
        <li key={c.n} id={compact ? undefined : `s${c.n}`} className="clause">
          <span className="clause-n">Rule {c.n}</span>
          <span className="clause-title">{c.title}</span>
          <p className="clause-text">{c.text(law)}</p>
        </li>
      ))}
    </ol>
  );
}
