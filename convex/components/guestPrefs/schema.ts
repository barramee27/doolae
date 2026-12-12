import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  preferences: defineTable({
    tokenHash: v.string(),
    sealed: v.bytes(),
  }).index("by_token", ["tokenHash"]),
});
