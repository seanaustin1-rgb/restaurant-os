/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    serverActions: { bodySizeLimit: "11mb" },
    serverComponentsExternalPackages: ["mammoth", "unpdf"],
    outputFileTracingIncludes: {
      "/vault": ["./docs/spirit-vault/**"],
    },
  },
};

export default nextConfig;
