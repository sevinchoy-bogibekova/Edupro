import { useStudentCourse } from "@/lib/student-api";
import { useListHomework } from "@workspace/api-client-react";
import { useListNews } from "@workspace/api-client-react";
import { useAuth } from "@/components/auth-provider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import {
  BookOpen, Play, CheckCircle2, Clock, Newspaper, BookMarked, ChevronRight,
} from "lucide-react";
import { format } from "date-fns";
import { Link } from "wouter";

export default function StudentLmsPage() {
  const { user } = useAuth();
  const { data: course, isLoading: courseLoading } = useStudentCourse();
  const { data: homework = [], isLoading: hwLoading } = useListHomework(
    user?.profileId ? { groupId: String(course?.groupId ?? "") as any } : undefined,
  );
  const { data: news = [], isLoading: newsLoading } = useListNews();

  const pendingHw = homework.filter((h: any) => {
    if (!h.dueDate) return true;
    return new Date(h.dueDate) >= new Date();
  });

  const totalLessons = course?.totalLessons ?? 0;
  const completedLessons = course?.completedLessons ?? 0;
  const progressPct = course?.progressPercent ?? 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-serif font-bold tracking-tight">Mening kursim</h1>
        <p className="text-muted-foreground mt-1">Kurs, vazifalar va yangiliklar bir joyda.</p>
      </div>

      {/* Header stats */}
      <div className="rounded-2xl bg-gradient-to-r from-primary/20 via-primary/10 to-transparent border p-5 flex flex-wrap gap-6 items-center">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 rounded-xl bg-primary/20 flex items-center justify-center">
            <BookOpen className="h-6 w-6 text-primary" />
          </div>
          <div>
            <div className="text-2xl font-bold font-serif text-primary">{progressPct}%</div>
            <div className="text-xs text-muted-foreground">Umumiy progress</div>
          </div>
        </div>
        <div className="h-10 w-px bg-border hidden sm:block" />
        <div>
          <div className="text-2xl font-bold font-serif">{completedLessons}/{totalLessons}</div>
          <div className="text-xs text-muted-foreground">O'tilgan darslar</div>
        </div>
        <div className="h-10 w-px bg-border hidden sm:block" />
        <div>
          <div className="text-2xl font-bold font-serif">1</div>
          <div className="text-xs text-muted-foreground">Kurs</div>
        </div>
      </div>

      {/* Course card */}
      {courseLoading ? (
        <div className="h-56 rounded-xl bg-muted animate-pulse" />
      ) : course ? (
        <Card className="overflow-hidden">
          <div className="relative h-44 bg-gradient-to-br from-primary/30 to-primary/10">
            {course.imageUrl && (
              <img
                src={course.imageUrl}
                alt={course.title}
                className="absolute inset-0 w-full h-full object-cover"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
            <div className="absolute bottom-0 left-0 p-4 text-white">
              <h2 className="text-lg font-bold leading-tight">{course.title}</h2>
              {course.groupName && (
                <p className="text-sm text-white/80 mt-0.5">{course.groupName}</p>
              )}
            </div>
          </div>
          <CardContent className="p-4 space-y-4">
            <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
              <span className="flex items-center gap-1">
                <BookOpen className="h-4 w-4" />
                {totalLessons} dars
              </span>
              {course.schedule && (
                <span className="flex items-center gap-1">
                  <Clock className="h-4 w-4" />
                  {course.schedule}
                </span>
              )}
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Progress</span>
                <span>{completedLessons}/{totalLessons} dars</span>
              </div>
              <Progress value={progressPct} className="h-2" />
            </div>

            {course.nextLesson && (
              <div className="flex items-center justify-between p-3 rounded-lg bg-primary/5 border border-primary/20">
                <div>
                  <p className="text-xs text-muted-foreground">Keyingi dars</p>
                  <p className="text-sm font-medium mt-0.5">{course.nextLesson.title}</p>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </div>
            )}

            <Link href="/student/courses">
              <Button className="w-full gap-2">
                <Play className="h-4 w-4" />
                O'qishni boshlash
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground text-sm">
            Kurs topilmadi.
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {/* Pending homework */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <BookMarked className="h-5 w-5 text-primary" />
              Kutayotgan vazifalar
              <span className="ml-auto text-sm font-normal text-muted-foreground">
                ({pendingHw.length})
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {hwLoading ? (
              <p className="text-sm text-muted-foreground py-4 text-center">Yuklanmoqda...</p>
            ) : pendingHw.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-6 text-muted-foreground">
                <CheckCircle2 className="h-8 w-8 text-green-500/50" />
                <p className="text-sm">Barcha topshiriqlar bajarilgan!</p>
              </div>
            ) : (
              <div className="space-y-2">
                {pendingHw.slice(0, 5).map((hw: any) => (
                  <div key={hw.id} className="flex items-center justify-between p-3 rounded-lg border text-sm">
                    <p className="font-medium truncate">{hw.title}</p>
                    {hw.dueDate && (
                      <span className="text-xs text-muted-foreground shrink-0 ml-2">
                        {format(new Date(hw.dueDate), "dd.MM")}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Announcements */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Newspaper className="h-5 w-5 text-primary" />
              E'lonlar
            </CardTitle>
          </CardHeader>
          <CardContent>
            {newsLoading ? (
              <p className="text-sm text-muted-foreground py-4 text-center">Yuklanmoqda...</p>
            ) : news.length === 0 ? (
              <p className="text-sm text-muted-foreground py-6 text-center">E'lonlar yo'q</p>
            ) : (
              <div className="space-y-2">
                {news.slice(0, 4).map((n) => (
                  <div key={n.id} className="p-3 rounded-lg border text-sm space-y-0.5">
                    <p className="font-medium line-clamp-1">{n.title}</p>
                    <p className="text-xs text-muted-foreground line-clamp-1">{n.content}</p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
