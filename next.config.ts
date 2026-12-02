import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  webpack: (config, { dev }) => {
    for (const rule of config.module?.rules ?? []) {
      if (rule && typeof rule === "object" && "oneOf" in rule && Array.isArray(rule.oneOf)) {
        for (const subRule of rule.oneOf) {
          if (
            subRule &&
            typeof subRule === "object" &&
            Array.isArray(subRule.use) &&
            subRule.test instanceof RegExp &&
            subRule.test.test("globals.css") &&
            !subRule.test.test("globals.module.css")
          ) {
            subRule.use.push({
              loader: "@tailwindcss/turbopack",
              options: {
                base: process.cwd(),
                optimize: !dev,
              },
            });
          }
        }
      }
    }
    return config;
  },
};

export default nextConfig;
