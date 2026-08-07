import { pgTable, serial, integer, date, text, timestamp } from "drizzle-orm/pg-core";
import { groupsTable } from "./academics";

export const parentMeetingsTable = pgTable("parent_meetings", {
  id: serial("id").primaryKey(),
  groupId: integer("group_id").notNull().references(() => groupsTable.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  meetingDate: date("meeting_date", { mode: "string" }).notNull(),
  meetingTime: text("meeting_time").notNull(),
  location: text("location"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type ParentMeeting = typeof parentMeetingsTable.$inferSelect;
