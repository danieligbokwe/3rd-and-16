import type { NextConfig } from "next";

const config: NextConfig = {
  output: "export",
  // Writes /teams/index.html rather than /teams.html, which every static host serves the same way
  trailingSlash: true,
  // The type check is a step of its own in the checks, so a quick preview can leave it out here
  typescript: { ignoreBuildErrors: process.env.SKIP_TYPES === "1" },
};

export default config;
