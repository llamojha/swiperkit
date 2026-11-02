import type { NextConfig } from "next";

// Static export only (ADR 0001): no API route, server action or middleware.
// The workspace packages ship as TypeScript source with ".js" import specifiers, so Next compiles them
// and the webpack build maps ".js" to ".ts" and ".tsx".
const config: NextConfig = {
  output: "export",
  transpilePackages: ["@swiperkit/schema", "@swiperkit/core", "@swiperkit/ui"],
  images: { unoptimized: true },
  webpack(webpackConfig) {
    webpackConfig.resolve.extensionAlias = {
      ...webpackConfig.resolve.extensionAlias,
      ".js": [".ts", ".tsx", ".js"],
    };
    return webpackConfig;
  },
};

export default config;
