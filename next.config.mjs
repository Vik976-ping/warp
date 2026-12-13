/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  images: {
    unoptimized: true,
  },
};

const isCloudflare = process.env.CLOUDFLARE_WORKERS || process.env.CF_PAGES;
const isDocker = process.env.DOCKER_BUILD === '1';

if (isCloudflare) {
  // Static export for CF Workers/Pages — API handled by worker
  nextConfig.output = 'export';
  nextConfig.distDir = 'out';
  nextConfig.trailingSlash = true;
} else {
  if (isDocker) {
    // Standalone server for Docker/Dokploy
    nextConfig.output = 'standalone';
  }
  // Custom headers are not supported with `output: 'export'`.
  nextConfig.headers = async () => [
    {
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      ],
    },
  ];
}
// Vercel/Netlify — default (no output override needed)

export default nextConfig;
