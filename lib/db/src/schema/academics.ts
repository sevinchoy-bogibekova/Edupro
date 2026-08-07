import { pgTable, serial, text, integer, date, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const subjectsTable = pgTable("subjects", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
});
export const insertSubjectSchema = createInsertSchema(subjectsTable).omit({ id: true });
export type InsertSubject = z.infer<typeof insertSubjectSchema>;
export type Subject = typeof subjectsTable.$inferSelect;

export const teachersTable = pgTable("teachers", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  subjectId: integer("subject_id").references(() => subjectsTable.id),
  experienceYears: integer("experience_years"),
});
export const insertTeacherSchema = createInsertSchema(teachersTable).omit({ id: true });
export type InsertTeacher = z.infer<typeof insertTeacherSchema>;
export type Teacher = typeof teachersTable.$inferSelect;

export const parentsTable = pgTable("parents", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
});
export const insertParentSchema = createInsertSchema(parentsTable).omit({ id: true });
export type InsertParent = z.infer<typeof insertParentSchema>;
export type Parent = typeof parentsTable.$inferSelect;

export const groupsTable = pgTable("groups", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  teacherId: integer("teacher_id").references(() => teachersTable.id),
  subjectId: integer("subject_id").references(() => subjectsTable.id),
  startDate: date("start_date", { mode: "string" }),
  endDate: date("end_date", { mode: "string" }),
  startTime: text("start_time"),
  endTime: text("end_time"),
  // Haftalik jadval uchun: "1,3,5" = Dushanba, Chorshanba, Juma (0=Yak, 1=Du, ..., 6=Shan)
  scheduleDays: text("schedule_days"),
  // "online" | "offline" | "hybrid"
  scheduleType: text("schedule_type").default("offline"),
  active: boolean("active").notNull().default(false),
});
export const insertGroupSchema = createInsertSchema(groupsTable).omit({ id: true });
export type InsertGroup = z.infer<typeof insertGroupSchema>;
export type Group = typeof groupsTable.$inferSelect;

export const studentsTable = pgTable("students", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  parentId: integer("parent_id").references(() => parentsTable.id, { onDelete: "set null" }),
  groupId: integer("group_id").references(() => groupsTable.id),
  birthDate: date("birth_date", { mode: "string" }),
  address: text("address"),
});
export const insertStudentSchema = createInsertSchema(studentsTable).omit({ id: true });
export type InsertStudent = z.infer<typeof insertStudentSchema>;
export type Student = typeof studentsTable.$inferSelect;
