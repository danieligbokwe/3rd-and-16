import { readFileSync } from "node:fs";
import path from "node:path";

type SiteConfig = { name: string; url: string };

/** The site's name and address. site.config.json is the only place they are set (D-005). */
export const site: SiteConfig = JSON.parse(
  readFileSync(path.join(process.cwd(), "..", "site.config.json"), "utf8"),
);
