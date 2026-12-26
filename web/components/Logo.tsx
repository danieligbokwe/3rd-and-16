import { readFileSync } from "node:fs";
import path from "node:path";
import { site } from "@/lib/site";

const drawing = readFileSync(path.join(process.cwd(), "public/logo/header.svg"), "utf8");

/**
 * The site's name as a drawing (D-022). A drawing cannot follow a rename, so its title says which
 * name it spells. Any other name shows as plain type until it has a drawing of its own.
 */
export function Logo() {
  if (!drawing.includes(`<title>${site.name}</title>`)) return site.name;
  return (
    <picture>
      {/* The small letters are bolder here, so they stay readable on a phone */}
      <source media="(width < 560px)" srcSet="/logo/phone.svg" />
      <img src="/logo/header.svg" alt={site.name} width="158" height="54" />
    </picture>
  );
}
