import { pgTable, serial, text, integer, jsonb, timestamp, unique } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { groupsTable, subjectsTable, teachersTable, studentsTable } from "./academics";

export interface TestQuestion {
  question: string;
  options: string[];
  correctIndex: number;
}

export const testsTable = pgTable("tests", {
  id: serial("id").primaryKey(),
  groupId: integer("group_id").notNull().references(() => groupsTable.id),
  subjectId: integer("subject_id").references(() => subjectsTable.id),
  teacherId: integer("teacher_id").notNull().references(() => teachersTable.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  questions: jsonb("questions").$type<TestQuestion[]>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const insertTestSchema = createInsertSchema(testsTable).omit({ id: true, createdAt: true });
export type InsertTest = z.infer<typeof insertTestSchema>;
export type Test = typeof testsTable.$inferSelect;

export const testSubmissionsTable = pgTable(
  "test_submissions",
  {
    id: serial("id").primaryKey(),
    testId: integer("test_id").notNull().references(() => testsTable.id, { onDelete: "cascade" }),
    studentId: integer("student_id").notNull().references(() => studentsTable.id, { onDelete: "cascade" }),
    answers: jsonb("answers").$type<number[]>().notNull(),
    score: integer("score").notNull(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("test_submissions_test_student_unique").on(t.testId, t.studentId)],
);
export const insertTestSubmissionSchema = createInsertSchema(testSubmissionsTable).omit({
  id: true,
  submittedAt: true,
});
export type InsertTestSubmission = z.infer<typeof insertTestSubmissionSchema>;
export type TestSubmission = typeof testSubmissionsTable.$inferSelect;
