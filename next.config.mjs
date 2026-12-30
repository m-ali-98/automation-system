/** @type {import('next').NextConfig} */
const nextConfig = {
  // better-sqlite3 is a native module and must be loaded by Node, not bundled.
  serverExternalPackages: ['better-sqlite3', 'bcryptjs', 'jsonwebtoken'],
  poweredByHeader: false,
  reactStrictMode: true,
  async headers() {
    return [
      {
        source: '/api/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'same-origin' },
        ],
      },
    ];
  },
};

export default nextConfig;
