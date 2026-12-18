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
        source: '/health',
        destination: `${process.env.BACKEND_INTERNAL_URL ?? 'http://localhost:8001'}/health`,
      },
    ];
  },
};

module.exports = nextConfig;
