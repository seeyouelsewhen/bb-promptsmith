import { readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";

// bb's build imports .md files as text (`with { type: "text" }`); do the same under vitest.
export default defineConfig({
  plugins: [
    {
      name: "markdown-as-text",
      enforce: "pre",
      load: (id) => (id.endsWith(".md") ? `export default ${JSON.stringify(readFileSync(id, "utf8"))};` : null),
    },
  ],
});
