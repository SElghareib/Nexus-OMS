/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: 'standalone',
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${process.env.BACKEND_INTERNAL_URL ?? 'http://localhost:8001'}/api/:path*`,
      },
      {
        source: '/api-docs',
        destination: `${process.env.BACKEND_INTERNAL_URL ?? 'http://localhost:8001'}/docs`,
      },
      {
        source: '/api-openapi.json',
        destination: `${process.env.BACKEND_INTERNAL_URL ?? 'http://localhost:8001'}/openapi.json`,
      },
      {
        source: '/openapi.json',
        destination: `${process.env.BACKEND_INTERNAL_URL ?? 'http://localhost:8001'}/openapi.json`,
      },
      {
        source: '/docs/oauth2-redirect',
        destination: `${process.env.BACKEND_INTERNAL_URL ?? 'http://localhost:8001'}/docs/oauth2-redirect`,
      },
      {
        source: '/docs/:path*',
        destination: `${process.env.BACKEND_INTERNAL_URL ?? 'http://localhost:8001'}/docs/:path*`,
      },
      {
        source: '/health',
        destination: `${process.env.BACKEND_INTERNAL_URL ?? 'http://localhost:8001'}/health`,
      },
    ];
  },
};

module.exports = nextConfig;
