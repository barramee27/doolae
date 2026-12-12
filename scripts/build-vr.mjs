import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { build } from "esbuild";

const out = resolve(process.argv[2] ?? "dist/Doolae-VR-Walk.html");
const read = (p) => readFileSync(p, "utf8");
const encode = (p) => readFileSync(p).toString("base64");
const result = await build({
  stdin: {
    contents: `import {createRoot} from "react-dom/client";
   import WalkVR from "./src/chiangmai/vr/WalkVR";
   createRoot(document.getElementById("root")).render(<WalkVR standalone/>);`,
    resolveDir: process.cwd(),
    loader: "tsx",
  },
  minify: true,
  write: false,
  outdir: "offline",
  bundle: true,
  legalComments: "none",
  jsx: "automatic",
  target: "es2022",
  define: { "import.meta.env.BASE_URL": '""', "process.env.NODE_ENV": '"production"' },
  plugins: [
    {
      name: "offline-elevation",
      setup(builder) {
        builder.onLoad({ filter: /[\\/]vr[\\/]hills\.ts$/ }, ({ path }) => {
          const src = read(path);
          const start = src.indexOf("const res = await fetch(");
          const end = src.indexOf("if (!res.ok)", start);
          if (start < 0 || end < 0) throw Error("Check the offline elevation adapter");
          const inline = `signal.throwIfAborted()
       const data=atob(document.getElementById('relief').textContent)
       const res=new Response(Uint8Array.from(data,c=>c.charCodeAt(0)))
     `;
          return { contents: src.slice(0, start) + inline + src.slice(end), loader: "ts" };
        });
      },
    },
  ],
});
const file = (ext) => result.outputFiles.find((f) => f.path.endsWith(ext)).text;
const js = file(".js");
const hash = createHash("sha256").update(js).digest("base64");
const font = (name, path) =>
  `@font-face{font-family:"${name}";font-weight:100 900;font-display:swap;src:url(data:font/woff2;base64,${encode("node_modules/@fontsource-variable/" + path + "-wght-normal.woff2")}) format("woff2")}`;
const css =
  font("DM Sans Variable", "dm-sans/files/dm-sans-latin") +
  font("Noto Sans Thai Variable", "noto-sans-thai/files/noto-sans-thai-thai") +
  file(".css");
const licenses = [
  "three",
  "react",
  "react-dom",
  "scheduler",
  "lucide-react",
  "@fontsource-variable/dm-sans",
  "@fontsource-variable/noto-sans-thai",
]
  .map((name) => read("node_modules/" + name + "/LICENSE"))
  .join("\n");
const notes = (read("public/doi/CREDITS.md") + "\n" + licenses).replaceAll("--", "- -");
const html = `<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'none';connect-src 'none';script-src 'sha256-${hash}';font-src data:;style-src 'unsafe-inline';img-src data: blob:;base-uri 'none';form-action 'none'"><title>Doolae · เดินเที่ยวเชียงใหม่ VR</title><style>${css}</style></head><body><main id="root"></main><noscript>JavaScript and WebGL 2 required.</noscript><script type="application/octet-stream" id="relief">${encode("public/doi/doi.bin")}</script><script>${js}</script><!--${notes}--></body></html>`;
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(out, (Buffer.byteLength(html) / 1048576).toFixed(2), "MiB");
