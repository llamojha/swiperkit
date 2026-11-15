import type { NextConfig } from "next";

// Optional path prefix when several apps share one site (ADR 0001, "Hosting: one site, one path per app").
// Unset or empty builds at "/". Otherwise it must be "/" plus lowercase letters, digits and hyphens, e.g. "/foodsense".
// Next prefixes the page links and the "_next" assets with basePath, so no assetPrefix is needed for a static export.
function readBasePath(value: string | undefined): string {
  if (value === undefined || value === "") return "";
  if (!/^\/[a-z0-9-]+$/.test(value)) {
    throw new Error(
      `SWIPERKIT_BASE_PATH is "${value}". Leave it unset, or use "/" followed by lowercase letters, digits and hyphens (for example "/foodsense").`,
    );
  }
  return value;
}

// Static export only (ADR 0001): no API route, server action or middleware.
// The workspace packages ship as TypeScript source with ".js" import specifiers, so Next compiles them
// and the webpack build maps ".js" to ".ts" and ".tsx".
const config: NextConfig = {
  output: "export",
  basePath: readBasePath(process.env.SWIPERKIT_BASE_PATH),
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
