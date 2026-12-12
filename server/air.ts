import { get } from "node:https";
import { rootCertificates } from "node:tls";
import { intermediates } from "./issuer.ts";
import { stations, parseLive, publicFeed } from "../src/chiangmai/data.ts";
const url = "https://air4thai.pcd.go.th/services/getNewAQI_JSON.php";
const sizeLimit = 1_048_576;
export function loadAir() {
  return new Promise<unknown>((resolve, reject) => {
    const req = get(
      url,
      {
        signal: AbortSignal.timeout(8_000),
        ca: [...rootCertificates, ...intermediates],
        headers: { Accept: "application/json" },
      },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error("Air4Thai status"));
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (b: Buffer) => {
          size += b.length;
          if (size > sizeLimit) {
            res.destroy(new Error("Oversize response"));
            return;
          }
          chunks.push(b);
        });
        res.on("error", reject);
        res.on("end", () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString()));
          } catch {
            reject(new Error("Malformed response"));
          }
        });
      },
    );
    req.on("error", reject);
  });
}
export function stationRows(raw: unknown) {
  const map = parseLive(publicFeed(raw));
  return stations.flatMap((st) => {
    const v = map.get(st.id);
    return v ? [{ ...v, name: st.name_th, area: st.area_th }] : [];
  });
}
export function airCache(load: () => Promise<unknown>, now = Date.now) {
  let pending: Promise<ReturnType<typeof stationRows>> | undefined;
  let cached: ReturnType<typeof stationRows> | undefined;
  let until = 0;
  return async () => {
    if (cached && until > now()) return cached;
    if (!pending)
      pending = load()
        .then(stationRows)
        .then((rows) => {
          cached = rows;
          until = now() + 300000;
          return rows;
        })
        .finally(() => {
          pending = undefined;
        });
    return pending;
  };
}
export const readings = airCache(loadAir);
