import { pgTable, serial, text, integer, boolean, timestamp, unique, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { groupsTable } from "./academics";
import { studentsTable } from "./academics";

export const coursesTable = pgTable("courses", {
  id: serial("id").primaryKey(),
  groupId: integer("group_id").references(() => groupsTable.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  description: text("description"),
  imageUrl: text("image_url"),
  totalDays: integer("total_days"),
  schedule: text("schedule"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const insertCourseSchema = createInsertSchema(coursesTable).omit({ id: true, createdAt: true });
export type InsertCourse = z.infer<typeof insertCourseSchema>;
export type Course = typeof coursesTable.$inferSelect;

export const courseModulesTable = pgTable("course_modules", {
  id: serial("id").primaryKey(),
  courseId: integer("course_id").notNull().references(() => coursesTable.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  order: integer("order").notNull().default(0),
});
export const insertCourseModuleSchema = createInsertSchema(courseModulesTable).omit({ id: true });
export type InsertCourseModule = z.infer<typeof insertCourseModuleSchema>;
export type CourseModule = typeof courseModulesTable.$inferSelect;

export const lessonsTable = pgTable("lessons", {
  id: serial("id").primaryKey(),
  moduleId: integer("module_id").notNull().references(() => courseModulesTable.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description"),
  durationMin: integer("duration_min").default(45),
  order: integer("order").notNull().default(0),
  isLocked: boolean("is_locked").notNull().default(false),
  videoUrl: text("video_url"),
  isOnline: boolean("is_online").notNull().default(false),
  textContent: text("text_content"),
  testId: integer("test_id"),
});
export const insertLessonSchema = createInsertSchema(lessonsTable).omit({ id: true });
export type InsertLesson = z.infer<typeof insertLessonSchema>;
export type Lesson = typeof lessonsTable.$inferSelect;

export const lessonProgressTable = pgTable("lesson_progress", {
  id: serial("id").primaryKey(),
  studentId: integer("student_id").notNull().references(() => studentsTable.id, { onDelete: "cascade" }),
  lessonId: integer("lesson_id").notNull().references(() => lessonsTable.id, { onDelete: "cascade" }),
  completedAt: timestamp("completed_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [unique("lesson_progress_unique").on(t.studentId, t.lessonId)]);
export type LessonProgress = typeof lessonProgressTable.$inferSelect;

// Kurs ↔ Guruh ko'p-ko'p (many-to-many) jadval
export const courseGroupsTable = pgTable("course_groups", {
  id: serial("id").primaryKey(),
  courseId: integer("course_id").notNull().references(() => coursesTable.id, { onDelete: "cascade" }),
  groupId: integer("group_id").notNull().references(() => groupsTable.id, { onDelete: "cascade" }),
}, (t) => [unique("course_groups_unique").on(t.courseId, t.groupId)]);
export type CourseGroup = typeof courseGroupsTable.$inferSelect;

// AI-generated lesson content (summary + quiz)
export const lessonAiContentTable = pgTable("lesson_ai_content", {
  id: serial("id").primaryKey(),
  lessonId: integer("lesson_id").notNull().references(() => lessonsTable.id, { onDelete: "cascade" }),
  summary: text("summary"),
  quiz: jsonb("quiz").$type<any[]>(),
  generatedAt: timestamp("generated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [unique("lesson_ai_content_lesson_unique").on(t.lessonId)]);
export type LessonAiContent = typeof lessonAiContentTable.$inferSelect;

// AI quiz submission results
export const lessonQuizSubmissionsTable = pgTable("lesson_quiz_submissions", {
  id: serial("id").primaryKey(),
  lessonId: integer("lesson_id").notNull().references(() => lessonsTable.id, { onDelete: "cascade" }),
  studentId: integer("student_id").notNull().references(() => studentsTable.id, { onDelete: "cascade" }),
  score: integer("score").notNull().default(0),
  totalQuestions: integer("total_questions").notNull().default(0),
  xpEarned: integer("xp_earned").notNull().default(0),
  submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [unique("lesson_quiz_sub_unique").on(t.lessonId, t.studentId)]);
export type LessonQuizSubmission = typeof lessonQuizSubmissionsTable.$inferSelect;
