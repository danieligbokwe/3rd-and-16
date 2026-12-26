import type { NextConfig } from "next";

const config: NextConfig = {
  output: "export",
  // Writes /teams/index.html rather than /teams.html, which every static host serves the same way
  trailingSlash: true,
};

export default config;
