import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { POST as explain } from "../api/explain.ts";
import { POST as voice } from "../api/voice.ts";
import { cachedProvider, isObject } from "../api/_lib/sponsor.ts";
import { activities, conditions, plan, type Activity, type Condition } from "../src/chiangmai/rules.ts";
import { thaiPlan } from "../src/chiangmai/plan-th.ts";

const fakeOrigin = "https://example.org";
const base = { level: 3, activity: "run", profile: ["older", "asthma"], thai: false, consent: true };
const page = "https://www.pcd.go.th/pcd_news/34396/";
const fields = ["XAI_API_KEY", "XAI_MODEL", "EXA_API_KEY", "ELEVENLABS_API_KEY", "ELEVENLABS_VOICE_ID"];
const original = fields.map((field) => process.env[field]);
const network = globalThis.fetch;
const calls: { url: string; content: string; redirect: string | undefined }[] = [];

function post(payload: unknown = base, origin = fakeOrigin) {
  return new Request(`${fakeOrigin}/api/test`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json; charset=UTF-8",
      Origin: origin,
      Cookie: "unused=marker",
    },
    body: JSON.stringify(payload),
  });
}

async function json(response: Response) {
  const data: unknown = await response.json();
  assert.ok(isObject(data));
  return data;
}

function stub(reply: (url: string) => Response) {
  globalThis.fetch = async (input, options) => {
    const url = String(input);
    calls.push({ url, content: String(options?.body), redirect: options?.redirect });
    return reply(url);
  };
}

function model(value: object) {
  return Response.json({
    status: "completed",
    output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(value) }] }],
  });
}

beforeEach(() => {
  for (const key of fields) delete process.env[key];
  calls.length = 0;
  stub(() => {
    throw new Error("Unstubbed network call");
  });
});

afterEach(() => {
  fields.forEach((key, i) => {
    if (original[i] === undefined) delete process.env[key];
    else process.env[key] = original[i];
  });
  globalThis.fetch = network;
});

test("Both endpoints reject free text, invalid enums, oversized bodies and missing consent before calling providers", async () => {
  for (const route of [explain, voice]) {
    assert.equal((await route(post({ ...base, consent: false }))).status, 403);
    assert.equal((await route(post(base, "https://other.example"))).status, 403);
    assert.equal((await route(post({ ...base, text: "x".repeat(1100) }))).status, 413);
    assert.equal((await route(new Request(fakeOrigin))).status, 405);
    assert.equal(
      (
        await route(
          new Request(fakeOrigin, { method: "POST", headers: { Origin: fakeOrigin }, body: "{}" }),
        )
      ).status,
      415,
    );
    for (const change of [
      { name: "test" },
      { text: "free speech" },
      { level: -1 },
      { level: 5 },
      { level: "3" },
      { level: 1.2 },
      { profile: ["older", "older"] },
      { profile: ["constructor"] },
      { profile: [null] },
      { activity: "__proto__" },
      { thai: "1" },
      { consent: 1 },
    ])
      assert.equal((await route(post({ ...base, ...change }))).status, 400);
  }
  assert.equal(calls.length, 0);
});

test("All 960 offline combinations preserve approved advice and never claim live sponsor service", async () => {
  const factors = Object.keys(conditions) as Condition[];
  for (const activity of Object.keys(activities) as Activity[]) {
    for (let flags = 0; flags < 32; flags++) {
      const profile = factors.filter((_, i) => flags & (1 << i));
      for (let level = 0; level <= 4; level++) {
        for (const thai of [true, false]) {
          const response = await explain(post({ level, activity, profile, thai, consent: flags > 0 }));
          assert.equal(response.status, 200);
          const data = await json(response);
          const headline = plan(level, activity, profile).headline;
          assert.equal(data.adjustment, thai ? thaiPlan(headline) : headline);
          assert.equal(data.grok, false);
          assert.equal(data.exa, false);
          assert.ok(Array.isArray(data.sources) && data.sources.length >= 2);
          if (thai) assert.match(String(data.explanation), /[ก-ฮ]/);
          assert.match(response.headers.get("cache-control") ?? "", /no-store/);
        }
      }
    }
  }
  assert.equal((await voice(post())).status, 503);
  assert.equal(calls.length, 0);
});

test("Unapproved model text and untrusted or misleading result URLs never reach the client", async () => {
  process.env.XAI_API_KEY = process.env.EXA_API_KEY = "test-only";
  stub((url) =>
    url.includes("api.x.ai")
      ? model({ reason: "unsafe content", adjustment: "unapproved" })
      : Response.json({
          results: [
            { url: "https://www.pcd.go.th.evil.test/pcd_news/34396/" },
            { url: "https://example.org@www.pcd.go.th/pcd_news/34396/" },
            { url: "http://www.pcd.go.th/pcd_news/34396/" },
            { url: "javascript:alert(1)" },
            { url: "https://www.who.int/other" },
          ],
        }),
  );
  const data = await json(await explain(post()));
  assert.equal(data.grok, false);
  assert.equal(data.exa, false);
  assert.equal(data.adjustment, "Move your run indoors");
  assert.doesNotMatch(JSON.stringify(data), /unsafe|unapproved|evil|javascript/);
  assert.equal(calls.length, 2);
});

test("Real API shapes, fixed public prompts, safe local personalization and deduplicated provider calls", async () => {
  process.env.XAI_API_KEY = process.env.EXA_API_KEY = "test-only";
  stub((url) =>
    url.includes("api.x.ai")
      ? model({ reason: "duration", adjustment: "step" })
      : Response.json({ results: [{ title: "Injected title", url: `${page}?tracking=foo` }] }),
  );
  const [sensitive, standard] = await Promise.all([
    explain(post()).then(json),
    explain(post({ ...base, profile: [], consent: false, thai: true })).then(json),
  ]);
  assert.equal(sensitive.grok, true);
  assert.equal(standard.exa, true);
  assert.equal(sensitive.adjustment, plan(3, "run", ["older", "asthma"]).step);
  assert.equal(standard.adjustment, thaiPlan(plan(3, "run", []).step));
  assert.ok(JSON.stringify(standard.sources).includes(page));
  assert.doesNotMatch(JSON.stringify(standard), /Injected|tracking|test-only/);
  assert.equal(calls.length, 2);
  for (const call of calls) {
    assert.equal(call.redirect, "error");
    assert.doesNotMatch(call.content, /asthma|older|consent|pregnant|profile|marker/i);
    const payload: unknown = JSON.parse(call.content);
    assert.ok(isObject(payload));
    if (call.url === "https://api.exa.ai/search") assert.ok(Array.isArray(payload.includeDomains));
    else {
      assert.equal(call.url, "https://api.x.ai/v1/responses");
      assert.equal(payload.store, false);
    }
  }
});

test("ElevenLabs accepts only plan-derived speech, rejects invalid responses, and returns a private MP3", async () => {
  process.env.ELEVENLABS_API_KEY = "test-only";
  stub(() => new Response("provider error", { headers: { "Content-Type": "audio/mpeg" } }));
  assert.equal((await voice(post())).status, 503);
  const sample = Uint8Array.from([73, 68, 51, 3, 0, 0, 0, 0, 0, 0, 255, 251]);
  stub(() => new Response(sample, { headers: { "Content-Type": "audio/mpeg" } }));
  const request = { ...base, thai: true };
  const res = await voice(post(request));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "audio/mpeg");
  assert.deepEqual(new Uint8Array(await res.arrayBuffer()), sample);
  assert.equal((await voice(post(request))).status, 200);
  assert.equal(calls.length, 2);
  const payload: unknown = JSON.parse(calls[1].content);
  assert.ok(isObject(payload));
  const { headline, step, note } = plan(3, "run", ["older", "asthma"]);
  assert.equal(payload.text, [headline, step, note].map(thaiPlan).join("  "));
  assert.equal(payload.language_code, "th");
  assert.equal(payload.model_id, "eleven_v3");
  assert.doesNotMatch(calls[1].content, /asthma|older|consent|marker|profile/);
});

test("New requests are rate limited while repeated approved scenarios can use a cached result", async () => {
  const cache = cachedProvider<string>(60_000, 1);
  assert.equal(await cache("same", async () => "ok"), "ok");
  assert.equal(await cache("same", async () => "should not run"), "ok");
  await assert.rejects(cache("different", async () => "not allowed"));
});
