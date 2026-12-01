import path from "node:path";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const apiPort = env.PORT || "8080";

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, "src"),
      },
    },
    server: {
      port: Number(env.VITE_PORT || 5173),
      proxy: {
        "/api": {
          target: `http://localhost:${apiPort}`,
          changeOrigin: true,
        },
      },
    },
    preview: {
      port: Number(env.VITE_PORT || 5173),
    },
    build: {
      outDir: "dist",
      emptyOutDir: true,
      // Split heavy vendor code into cacheable chunks so no single bundle
      // exceeds the 500 kB warning threshold.
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: "react-vendor",
                test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              },
              {
                name: "motion",
                test: /node_modules[\\/](framer-motion|motion-dom|motion-utils)[\\/]/,
              },
              {
                name: "markdown",
                test: /node_modules[\\/](react-markdown|remark-|rehype-|micromark|mdast-|hast-|lowlight|highlight\.js|unified|vfile|unist-|property-information|space-separated-tokens|comma-separated-tokens|character-entities|trim-lines|devlop|bail|trough|html-url-attributes|longest-streak|zwitch|ccount|markdown-table|decode-named-character-reference)/,
              },
              {
                name: "vendor",
                test: /node_modules/,
              },
            ],
          },
        },
      },
    },
  };
});
