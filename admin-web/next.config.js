/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Lets a verification build or a second dev server use its own folder without touching the running one.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  async rewrites() {
    if (process.env.VERCEL && !process.env.BACKEND_INTERNAL_URL) {
      throw new Error("Missing BACKEND_INTERNAL_URL on Vercel");
    }
    const backend = (process.env.BACKEND_INTERNAL_URL ?? "http://localhost:4000").replace(/\/+$/, "");
    return [{ source: "/api/:path*", destination: `${backend}/:path*` }];
  },
};

module.exports = nextConfig;
