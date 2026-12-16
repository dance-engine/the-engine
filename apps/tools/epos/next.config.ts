import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The till screen route reads its font from disk, so make sure it ships with the route.
  outputFileTracingIncludes: {
    "/api/till-screen": ["./assets/**"],
  },
};

export default nextConfig;
