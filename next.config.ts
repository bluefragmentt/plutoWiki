import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: path.resolve(process.cwd()),
  serverExternalPackages: ["chokidar", "gray-matter", "bcryptjs"],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
