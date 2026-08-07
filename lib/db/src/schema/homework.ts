import { pgTable, serial, text, integer, date, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { groupsTable, subjectsTable, teachersTable, studentsTable } from "./academics";
 
export const homeworkTable = pgTable("homework", {
  id: serial("id").primaryKey(),
  // groupId is now nullable: a homework is either assigned to a whole group
  // (groupId set, studentId null) or to a single student (studentId set).
  // Application code enforces that exactly one of the two is present.
  groupId: integer("group_id").references(() => groupsTable.id),
  studentId: integer("student_id").references(() => studentsTable.id, { onDelete: "cascade" }),
  subjectId: integer("subject_id").references(() => subjectsTable.id),
  teacherId: integer("teacher_id").notNull().references(() => teachersTable.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description"),
  dueDate: date("due_date", { mode: "string" }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const insertHomeworkSchema = createInsertSchema(homeworkTable).omit({ id: true, createdAt: true });
export type InsertHomework = z.infer<typeof insertHomeworkSchema>;
export type Homework = typeof homeworkTable.$inferSelect;
 
export const homeworkSubmissionsTable = pgTable("homework_submissions", {
  id: serial("id").primaryKey(),
  homeworkId: integer("homework_id").notNull().references(() => homeworkTable.id, { onDelete: "cascade" }),
  studentId: integer("student_id").notNull().references(() => studentsTable.id, { onDelete: "cascade" }),
  content: text("content"),
  fileUrl: text("file_url"),
  status: text("status").notNull().default("pending"),
  grade: integer("grade"),
  teacherComment: text("teacher_comment"),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const insertHomeworkSubmissionSchema = createInsertSchema(homeworkSubmissionsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertHomeworkSubmission = z.infer<typeof insertHomeworkSubmissionSchema>;
export type HomeworkSubmission = typeof homeworkSubmissionsTable.$inferSelect;