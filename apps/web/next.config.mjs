import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';

// The web app runs from apps/web, while deployment keeps one shared .env at the
// repository root. Load it for server-side API calls; existing process env wins.
loadDotenv({ path: resolve(process.cwd(), '../../.env') });

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ['@news/shared'],
  output: 'standalone',
  images: {
    remotePatterns: [
      // Canonical media origin: /api/media/* proxied to the NestJS API by the
      // dev middleware and by Caddy in production. Legacy /media/* stays
      // allowed so previously generated absolute URLs keep working.
      { protocol: 'http', hostname: '127.0.0.1', port: '4000', pathname: '/api/media/**' },
      { protocol: 'http', hostname: 'localhost', port: '4000', pathname: '/api/media/**' },
      { protocol: 'http', hostname: '127.0.0.1', port: '4000', pathname: '/media/**' },
      { protocol: 'http', hostname: 'localhost', port: '4000', pathname: '/media/**' },
      { protocol: 'https', hostname: '**', pathname: '/api/media/**' },
      { protocol: 'https', hostname: '**', pathname: '/media/**' },
    ],
    formats: ['image/webp'],
  },
  async headers() {
    return [
      { source: '/sw.js', headers: [
        { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' },
        { key: 'Service-Worker-Allowed', value: '/' },
      ] },
      { source: '/(.*)', headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ] },
    ];
  },
};
export default nextConfig;