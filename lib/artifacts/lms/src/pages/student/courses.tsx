import { useStudentCourse } from "@/lib/student-api";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  BookOpen, CheckCircle2, Circle, Lock, PlayCircle,
  Clock, ChevronDown, ChevronRight, Calendar, Layers, FileText,
} from "lucide-react";
import { useState } from "react";
import { useLocation } from "wouter";

function LessonStatusIcon({ isCompleted, isLocked, isCurrent }: {
  isCompleted: boolean;
  isLocked: boolean;
  isCurrent: boolean;
}) {
  if (isCompleted) return <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0" />;
  if (isLocked) return <Lock className="w-5 h-5 text-muted-foreground/50 shrink-0" />;
  if (isCurrent) return <PlayCircle className="w-5 h-5 text-primary shrink-0" />;
  return <Circle className="w-5 h-5 text-muted-foreground shrink-0" />;
}

export default function StudentCoursesPage() {
  const { data: course, isLoading } = useStudentCourse();
  const [, navigate] = useLocation();
  const [openModules, setOpenModules] = useState<Set<number>>(new Set());

  function toggleModule(id: number) {
    setOpenModules((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-48 rounded-2xl" />
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-20 rounded-xl" />)}
        </div>
      </div>
    );
  }

  if (!course) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-serif font-bold tracking-tight">Mening kursim</h1>
          <p className="text-muted-foreground mt-1">Kurs dasturi va darslar ro'yxati.</p>
        </div>
        <div className="flex flex-col items-center justify-center py-24 text-center gap-4">
          <div className="w-20 h-20 rounded-full bg-muted flex items-center justify-center">
            <BookOpen className="w-10 h-10 text-muted-foreground" />
          </div>
          <div>
            <h2 className="text-xl font-semibold">Kurs topilmadi</h2>
            <p className="text-muted-foreground mt-1">Siz hali biror guruhga biriktirilmagansiz.</p>
          </div>
        </div>
      </div>
    );
  }

  // Joriy dars = birinchi tugatilmagan va qulflashmasagan dars
  const allLessons = course.modules.flatMap((m) => m.lessons);
  const currentLesson = allLessons.find((l) => !l.isCompleted && !l.isLocked);

  return (
    <div className="space-y-6">
      {/* Kurs Banner */}
      <div className="relative rounded-2xl overflow-hidden bg-gradient-to-br from-primary to-primary/70 text-white p-6 md:p-8">
        {course.imageUrl && (
          <img
            src={course.imageUrl}
            alt={course.title}
            className="absolute inset-0 w-full h-full object-cover opacity-20"
          />
        )}
        <div className="relative z-10">
          <Badge className="bg-white/20 text-white border-white/30 mb-3">
            {course.groupName}
          </Badge>
          <h1 className="text-2xl md:text-3xl font-bold font-serif mb-2">{course.title}</h1>
          {course.description && (
            <p className="text-white/80 text-sm mb-4 max-w-xl">{course.description}</p>
          )}

          {/* Stats qatori */}
          <div className="flex flex-wrap gap-4 text-sm mb-4">
            {course.totalDays && (
              <div className="flex items-center gap-1.5">
                <Clock className="w-4 h-4" /> {course.totalDays} kun
              </div>
            )}
            <div className="flex items-center gap-1.5">
              <BookOpen className="w-4 h-4" /> {course.totalLessons} dars
            </div>
            <div className="flex items-center gap-1.5">
              <Layers className="w-4 h-4" /> {course.modules.length} modul
            </div>
            {course.schedule && (
              <div className="flex items-center gap-1.5">
                <Calendar className="w-4 h-4" /> {course.schedule}
              </div>
            )}
          </div>

          {/* Progress bar */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-white/70">
              <span>{course.completedLessons} / {course.totalLessons} dars tugatildi</span>
              <span>{course.progressPercent}%</span>
            </div>
            <div className="w-full bg-white/20 rounded-full h-2.5">
              <div
                className="bg-white rounded-full h-2.5 transition-all duration-500"
                style={{ width: `${course.progressPercent}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Keyingi dars */}
      {currentLesson && (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                <PlayCircle className="w-5 h-5 text-primary" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Keyingi dars</div>
                <div className="font-semibold text-sm">{currentLesson.title}</div>
                {currentLesson.durationMin && (
                  <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                    <Clock className="w-3 h-3" /> {currentLesson.durationMin} daqiqa
                  </div>
                )}
              </div>
            </div>
            <Button
              size="sm"
              onClick={() => navigate(`/student/lesson/${currentLesson.id}`)}
            >
              <PlayCircle className="w-4 h-4 mr-1.5" />
              O'qishni boshlash
            </Button>
          </CardContent>
        </Card>
      )}

      {course.progressPercent === 100 && (
        <Card className="border-green-400/40 bg-green-50/50 dark:bg-green-950/20">
          <CardContent className="p-5 text-center">
            <div className="text-3xl mb-2">🏆</div>
            <h3 className="font-bold text-green-700 dark:text-green-400">Kurs tugatildi!</h3>
            <p className="text-sm text-muted-foreground mt-1">Barcha darslarni muvaffaqiyatli yakunladingiz</p>
          </CardContent>
        </Card>
      )}

      {/* Modullar ro'yxati */}
      <div className="space-y-3">
        <h2 className="text-lg font-semibold">Kurs tarkibi</h2>
        {(course.modules ?? []).map((mod, modIdx) => {
          const modCompleted = (mod.lessons ?? []).filter((l) => l.isCompleted).length;
          const isOpen = openModules.has(mod.id);

          return (
            <Collapsible key={mod.id} open={isOpen} onOpenChange={() => toggleModule(mod.id)}>
              <Card className="overflow-hidden">
                <CollapsibleTrigger asChild>
                  <button className="w-full text-left">
                    <CardHeader className="py-4 px-5 hover:bg-muted/40 transition-colors">
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 text-sm font-bold text-primary">
                            {modIdx + 1}
                          </div>
                          <div className="min-w-0">
                            <CardTitle className="text-sm font-semibold truncate">{mod.title}</CardTitle>
                            <CardDescription className="text-xs">
                              {modCompleted}/{(mod.lessons ?? []).length} dars · {" "}
                              {(mod.lessons ?? []).length > 0
                                ? Math.round((modCompleted / (mod.lessons ?? []).length) * 100)
                                : 0}%
                            </CardDescription>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <Progress
                            value={(mod.lessons ?? []).length > 0 ? (modCompleted / (mod.lessons ?? []).length) * 100 : 0}
                            className="w-20 h-1.5"
                          />
                          {isOpen ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
                        </div>
                      </div>
                    </CardHeader>
                  </button>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <div className="border-t divide-y">
                    {(mod.lessons ?? []).map((lesson) => {
                      const isCurrent = lesson.id === currentLesson?.id;
                      return (
                        <div
                          key={lesson.id}
                          onClick={() => !lesson.isLocked && navigate(`/student/lesson/${lesson.id}`)}
                          className={`flex items-center justify-between gap-3 px-5 py-3.5 transition-colors ${
                            lesson.isLocked
                              ? "opacity-50 cursor-not-allowed"
                              : "cursor-pointer hover:bg-muted/30"
                          } ${isCurrent ? "bg-primary/5" : ""}`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <LessonStatusIcon
                              isCompleted={lesson.isCompleted}
                              isLocked={lesson.isLocked}
                              isCurrent={isCurrent}
                            />
                            <div className="min-w-0">
                              <div className={`text-sm font-medium truncate ${lesson.isLocked ? "text-muted-foreground" : ""}`}>
                                {lesson.title}
                              </div>
                              <div className="flex items-center gap-3 mt-0.5 flex-wrap">
                                {lesson.durationMin && (
                                  <div className="text-xs text-muted-foreground flex items-center gap-1">
                                    <Clock className="w-3 h-3" /> {lesson.durationMin} daqiqa
                                  </div>
                                )}
                                {lesson.textContent && (
                                  <div className="text-xs text-muted-foreground flex items-center gap-1">
                                    <FileText className="w-3 h-3" /> Matn mavjud
                                  </div>
                                )}
                                {lesson.testId && (
                                  <div className="text-xs text-primary flex items-center gap-1">
                                    📝 Test bor
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {lesson.isCompleted && (
                              <Badge variant="secondary" className="text-green-700 bg-green-100 dark:bg-green-900/30 text-xs">
                                ✓ Tugatildi
                              </Badge>
                            )}
                            {!lesson.isLocked && (
                              <ChevronRight className="w-4 h-4 text-muted-foreground" />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CollapsibleContent>
              </Card>
            </Collapsible>
          );
        })}
      </div>
    </div>
  );
}
