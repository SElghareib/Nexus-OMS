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
        source: '/health',
        destination: `${process.env.BACKEND_INTERNAL_URL ?? 'http://localhost:8001'}/health`,
      },
    ];
  },
};

module.exports = nextConfig;
