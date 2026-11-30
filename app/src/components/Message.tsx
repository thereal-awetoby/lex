import Link from "next/link";
import { Shell } from "./Shell";
export function Message({
  title,
  text,
  back = true,
}: {
  title: string;
  text?: string;
  back?: boolean;
}) {
  return (
    <Shell>
      <div className="message">
        <h1 className="h2">{title}</h1>
        {text && <p className="muted">{text}</p>}
        {back && <Link href="/">Back to Lex</Link>}
      </div>
    </Shell>
  );
}
