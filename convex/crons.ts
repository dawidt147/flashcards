import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval(
  "dispatch study reminders",
  { minutes: 30 },
  internal.remindersNode.dispatchDueReminders,
);

export default crons;
