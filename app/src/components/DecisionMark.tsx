import { VERDICT, decisionKind } from "@/lib/law";
export function DecisionMark({ decision }: { decision: number | bigint }) {
  const kind = decisionKind(decision);
  return (
    <span className={`mark is-${kind}`}>
      <span aria-hidden="true">
        {kind === "allow"
          ? "●"
          : kind === "refuse"
            ? "⊘"
            : kind === "exception"
              ? "◐"
              : "?"}
      </span>{" "}
      {VERDICT[kind]}
    </span>
  );
}
