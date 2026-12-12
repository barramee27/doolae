import { v } from "convex/values";
import { mutation, query, type QueryCtx } from "./_generated/server";

function find(ctx: QueryCtx, tokenHash: string) {
  return ctx.db
    .query("preferences")
    .withIndex("by_token", (q) => q.eq("tokenHash", tokenHash))
    .unique();
}

export const read = query({
  args: { tokenHash: v.string() },
  returns: v.union(v.bytes(), v.null()),
  handler: async (ctx, { tokenHash }) => (await find(ctx, tokenHash))?.sealed ?? null,
});

export const save = mutation({
  args: { tokenHash: v.string(), sealed: v.bytes() },
  returns: v.null(),
  handler: async (ctx, { tokenHash, sealed }) => {
    const existing = await find(ctx, tokenHash);
    if (existing) {
      await ctx.db.patch("preferences", existing._id, { sealed });
    } else {
      await ctx.db.insert("preferences", { tokenHash, sealed });
    }
    return null;
  },
});

export const erase = mutation({
  args: { tokenHash: v.string() },
  returns: v.null(),
  handler: async (ctx, { tokenHash }) => {
    const existing = await find(ctx, tokenHash);
    if (existing) await ctx.db.delete("preferences", existing._id);
    return null;
  },
});
