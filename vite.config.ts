import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { readFile } from "node:fs/promises";

// Share the original public snapshot with Node, Vite and the standalone map.
// Resolve it as a module before Vite treats public/ files as URL-only assets.
function airDataset(): Plugin {
  const input = "public/data/doolae-chiangmai-3d-data.json";
  const virtual = "\0doolae-air-data";
  return {
    name: "doolae-air-data",
    enforce: "pre",
    resolveId(id) {
      return id === "../../" + input ? virtual : null;
    },
    async load(id) {
      if (id !== virtual) return null;
      const path = resolve(input);
      this.addWatchFile(path);
      const source = JSON.parse(await readFile(path, "utf8"));
      return "export default " + JSON.stringify(source);
    },
  };
}
import type { IncomingMessage, ServerResponse } from "node:http";

function localApi(): Plugin {
  const handler = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const match = req.url?.match(/^\/api\/(air|weather|explain|voice)(?:\?|$)/);
    if (!match) return next();
    try {
      const methods = await import(pathToFileURL(resolve("api/" + match[1] + ".ts")).href);
      const verb = req.method === "POST" ? "POST" : req.method === "GET" ? "GET" : "";
      if (!verb || !methods[verb]) {
        res.writeHead(405).end();
        return;
      }
      const parts: Buffer[] = [];
      let total = 0;
      for await (const c of req) {
        total += c.length;
        if (total > 1024) {
          res.writeHead(413).end();
          return;
        }
        parts.push(c);
      }
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
      const input = new Request("http://" + req.headers.host + req.url, {
        method: verb,
        headers,
        body: verb === "POST" ? Buffer.concat(parts) : undefined,
      });
      const result: Response = await methods[verb](input);
      result.headers.forEach((v, k) => res.setHeader(k, v));
      res.writeHead(result.status).end(Buffer.from(await result.arrayBuffer()));
    } catch {
      res.writeHead(503).end();
    }
  };
  return {
    name: "chiang-mai-local-api",
    configureServer(s) {
      s.middlewares.use(handler);
    },
    configurePreviewServer(s) {
      s.middlewares.use(handler);
    },
  };
}
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  for (const name of [
    "XAI_API_KEY",
    "XAI_MODEL",
    "EXA_API_KEY",
    "ELEVENLABS_API_KEY",
    "ELEVENLABS_VOICE_ID",
  ])
    if (env[name] && !process.env[name]) process.env[name] = env[name];
  // MapLibre is a single lazy ESM module. Keep the warning threshold close to its measured 1.09 MB minified size.
  return {
    build: { chunkSizeWarningLimit: 1120 },
    plugins: [airDataset(), react(), tailwindcss(), localApi()],
    base: process.env.STATIC_HOSTING_BASE_PATH ?? "/",
  };
});
