import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <section className="hero">
      <h1>No page here</h1>
      <p className="lede">
        The address may be mistyped. <Link href="/">See the offensive line ranking</Link>
      </p>
    </section>
  );
}
