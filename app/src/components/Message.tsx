"use client";
import {useNetwork} from "@/hooks/useNetwork";
import {pathOn} from "@/config/contracts";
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
  const net = useNetwork();
  return (
    <Shell>
      <div className="message">
        <h1 className="h2">{title}</h1>
        {text && <p className="muted">{text}</p>}
        {back && <Link href={pathOn(net, "/")}>Back to Lex</Link>}
      </div>
    </Shell>
  );
}
