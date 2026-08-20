import type { NextConfig } from "next";

const configuredDistDir = process.env.NEXT_DIST_DIR?.trim();

if (
  configuredDistDir &&
  (!/^[.A-Za-z0-9_-]+$/.test(configuredDistDir) ||
    configuredDistDir === "." ||
    configuredDistDir === "..")
) {
  throw new Error(
    "NEXT_DIST_DIR must be a simple project-local directory name",
  );
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  distDir: configuredDistDir || ".next",
};

export default nextConfig;
