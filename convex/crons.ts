import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Scheduled off the top of the hour per Convex cron guidelines.
crons.hourly(
  "cleanup expired Garmin OAuth PKCE states",
  { minuteUTC: 17 },
  internal.garminData.cleanupExpiredOAuthStates,
);

crons.hourly(
  "refresh live AQICN readings for recently active users",
  { minuteUTC: 5 },
  internal.airQuality.refreshActiveUsersAqi,
);

crons.interval(
  "refresh expiring Garmin OAuth 2.0 tokens",
  { minutes: 30 },
  internal.garmin.refreshExpiringTokens,
);

crons.interval(
  "sync active Garmin Personal API accounts",
  { minutes: 30 },
  internal.garmin.syncAllPersonalConnections,
);

export default crons;
