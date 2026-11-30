"use client";
export default function ErrorPage({reset}:{error:Error & {digest?:string};reset:()=>void}) {
  return <main className="message"><h1>Something went wrong</h1><p>The page could not be displayed. Check your connection and try again.</p><button type="button" className="btn btn-sm" onClick={reset}>Try again</button></main>;
}
