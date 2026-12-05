import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["postgres", "exceljs", "pdf-lib", "qrcode"],
};

export default nextConfig;
