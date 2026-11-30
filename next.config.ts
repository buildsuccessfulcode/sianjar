import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["or-tools-wasm"],
  outputFileTracingExcludes: {
    "/*": [
      "node_modules/or-tools-wasm/build/javascript/wasm/*.map",
      "node_modules/or-tools-wasm/build/javascript/wasm/graph_runtime*",
      "node_modules/or-tools-wasm/build/javascript/wasm/mathopt_runtime*",
      "node_modules/or-tools-wasm/build/javascript/wasm/mp_solver_runtime*",
      "node_modules/or-tools-wasm/build/javascript/wasm/pdlp_runtime*",
      "node_modules/or-tools-wasm/build/javascript/wasm/routing_runtime*",
      "node_modules/or-tools-wasm/build/javascript/wasm/set_cover_runtime*",
      "node_modules/or-tools-wasm/build/javascript/node-wasm/graph_runtime*",
      "node_modules/or-tools-wasm/build/javascript/node-wasm/mathopt_runtime*",
      "node_modules/or-tools-wasm/build/javascript/node-wasm/mp_solver_runtime*",
      "node_modules/or-tools-wasm/build/javascript/node-wasm/pdlp_runtime*",
      "node_modules/or-tools-wasm/build/javascript/node-wasm/routing_runtime*",
      "node_modules/or-tools-wasm/build/javascript/node-wasm/set_cover_runtime*",
      "node_modules/or-tools-wasm/build/javascript/node/knapsack*",
      "node_modules/or-tools-wasm/build/javascript/node/mathopt*",
      "node_modules/or-tools-wasm/build/javascript/node/mp-solver*",
      "node_modules/or-tools-wasm/build/javascript/node/network-flow*",
      "node_modules/or-tools-wasm/build/javascript/node/pdlp*",
      "node_modules/or-tools-wasm/build/javascript/node/rcpsp*",
      "node_modules/or-tools-wasm/build/javascript/node/routing*",
      "node_modules/or-tools-wasm/build/javascript/node/set-cover*",
    ],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "6mb",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
