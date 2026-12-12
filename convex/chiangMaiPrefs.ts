import { ConvexError, v } from "convex/values";
import { components } from "./_generated/api";
import { mutation, query } from "./_generated/server";

// A 256-bit bearer capability is independent of the dashboard's visible Garmin ID.
async function digest(token: string): Promise<string> {
  if (!/^[0-9a-f]{64}$/.test(token)) throw new ConvexError("Invalid guest key.");
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), (value) => value.toString(16).padStart(2, "0")).join("");
}

export const read = query({
  args: { token: v.string() },
  returns: v.union(v.bytes(), v.null()),
  handler: async (ctx, { token }): Promise<ArrayBuffer | null> =>
    ctx.runQuery(components.guestPrefs.records.read, { tokenHash: await digest(token) }),
});

export const save = mutation({
  args: { token: v.string(), sealed: v.bytes() },
  returns: v.null(),
  handler: async (ctx, { token, sealed }): Promise<null> => {
    // 12-byte IV + 256 padded plaintext bytes + 16-byte authentication tag.
    if (sealed.byteLength !== 284) throw new ConvexError("Invalid preferences payload.");
    return ctx.runMutation(components.guestPrefs.records.save, {
      tokenHash: await digest(token),
      sealed,
    });
  },
});

export const erase = mutation({
  args: { token: v.string() },
  returns: v.null(),
  handler: async (ctx, { token }): Promise<null> =>
    ctx.runMutation(components.guestPrefs.records.erase, { tokenHash: await digest(token) }),
});
