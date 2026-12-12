/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as aiAgent from "../aiAgent.js";
import type * as airQuality from "../airQuality.js";
import type * as chiangMaiPrefs from "../chiangMaiPrefs.js";
import type * as coachPrivacy from "../coachPrivacy.js";
import type * as crons from "../crons.js";
import type * as garmin from "../garmin.js";
import type * as garminData from "../garminData.js";
import type * as garminHelpers from "../garminHelpers.js";
import type * as garminPersonalHelpers from "../garminPersonalHelpers.js";
import type * as http from "../http.js";
import type * as profile from "../profile.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  aiAgent: typeof aiAgent;
  airQuality: typeof airQuality;
  chiangMaiPrefs: typeof chiangMaiPrefs;
  coachPrivacy: typeof coachPrivacy;
  crons: typeof crons;
  garmin: typeof garmin;
  garminData: typeof garminData;
  garminHelpers: typeof garminHelpers;
  garminPersonalHelpers: typeof garminPersonalHelpers;
  http: typeof http;
  profile: typeof profile;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  guestPrefs: import("../components/guestPrefs/_generated/component.js").ComponentApi<"guestPrefs">;
  staticHosting: import("@convex-dev/static-hosting/_generated/component.js").ComponentApi<"staticHosting">;
};
