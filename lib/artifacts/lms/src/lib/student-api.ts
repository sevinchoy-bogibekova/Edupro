/**
 * Student uchun qo'shimcha API hook'lar
 * Mavjud @workspace/api-client-react bilan birgalikda ishlatiladi
 */
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

// Base URL — same origin, cookies bilan
async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...options?.headers },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error ?? res.statusText);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

// ─── Types ──────────────────────────────────────────────────────────────────

export interface LessonWithProgress {
  id: number;
  moduleId: number;
  title: string;
  description: string | null;
  durationMin: number | null;
  order: number;
  isLocked: boolean;
  isCompleted: boolean;
  /** @nullable */
  textContent?: string | null;
  /** @nullable */
  testId?: number | null;
}

export interface CourseModuleWithLessons {
  id: number;
  courseId: number;
  title: string;
  order: number;
  lessons: LessonWithProgress[];
}

export interface MyCourse {
  id: number;
  groupId: number | null;
  title: string;
  description: string | null;
  imageUrl: string | null;
  totalDays: number | null;
  schedule: string | null;
  groupName: string | null;
  /** @nullable */
  startDate?: string | null;
  modules: CourseModuleWithLessons[];
  totalLessons: number;
  completedLessons: number;
  progressPercent: number;
  nextLesson: LessonWithProgress | null;
}

export interface StudentXp {
  xp: number;
  level: number;
  levelProgress: number;
  xpForNextLevel: number;
  levelProgressPercent: number;
}

export interface AchievementWithStatus {
  id: number;
  key: string;
  title: string;
  description: string;
  icon: string;
  xpReward: number;
  conditionType: string;
  conditionValue: number;
  earned: boolean;
  earnedAt: string | null;
}

// ─── Hooks ──────────────────────────────────────────────────────────────────

export function useStudentCourse() {
  return useQuery<MyCourse | null>({
    queryKey: ["student-course"],
    queryFn: () => apiFetch<MyCourse | null>("/courses/my"),
  });
}

export function useStudentXp() {
  return useQuery<StudentXp>({
    queryKey: ["student-xp"],
    queryFn: () => apiFetch<StudentXp>("/student/xp"),
  });
}

export function useStudentAchievements() {
  return useQuery<AchievementWithStatus[]>({
    queryKey: ["student-achievements"],
    queryFn: () => apiFetch<AchievementWithStatus[]>("/achievements"),
  });
}

export function useCompleteLesson() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (lessonId: number) =>
      apiFetch<{ alreadyCompleted: boolean; xpEarned: number }>(
        `/courses/lessons/${lessonId}/complete`,
        { method: "POST" }
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["student-course"] });
      qc.invalidateQueries({ queryKey: ["student-xp"] });
      qc.invalidateQueries({ queryKey: ["student-achievements"] });
    },
  });
}
