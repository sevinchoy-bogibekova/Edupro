import { useGetStudentDashboard } from "@workspace/api-client-react";
import { useStudentCourse, useStudentXp, useStudentAchievements } from "@/lib/student-api";
import { useListPayments } from "@workspace/api-client-react";
import { useAuth } from "@/components/auth-provider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  BookMarked, Calendar, ClipboardList, Trophy, Star,
  CheckCircle2, BookOpen, ChevronRight,
  MapPin, CreditCard, Zap, Lock,
} from "lucide-react";
import { format } from "date-fns";
import { Link } from "wouter";
import { paidAmountOf } from "@/lib/payment-utils";

// Circular progress ring component
function ProgressRing({
  percent,
  size = 72,
  strokeWidth = 6,
}: {
  percent: number;
  size?: number;
  strokeWidth?: number;
}) {
  const r = (size - strokeWidth) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (percent / 100) * circ;
  return (
    <svg width={size} height={size} className="-rotate-90">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="hsl(var(--primary) / 0.15)"
        strokeWidth={strokeWidth}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="hsl(var(--primary))"
        strokeWidth={strokeWidth}
        strokeDasharray={circ}
        strokeDashoffset={offset}
        strokeLinecap="round"
        className="transition-all duration-700"
      />
    </svg>
  );
}

const LEVEL_NAMES: Record<number, string> = {
  1: "Novichok", 2: "O'quvchi", 3: "Talaba", 4: "Mutaxassis", 5: "Expert",
};

function formatMoney(n: number | null | undefined) {
  if (!n) return "0";
  return n.toLocaleString("uz-UZ");
}

export default function StudentDashboardPage() {
  const { user } = useAuth();
  const { data: dashboard, isLoading: dashLoading } = useGetStudentDashboard();
  const { data: course, isLoading: courseLoading } = useStudentCourse();
  const { data: xpData, isLoading: xpLoading } = useStudentXp();
  const { data: achievements } = useStudentAchievements();
  const { data: payments = [] } = useListPayments(
    user?.profileId ? { studentId: String(user.profileId) as any } : undefined
  );

  const isLoading = dashLoading || courseLoading || xpLoading;

  const earnedAchievements = achievements?.filter((a) => a.earned) ?? [];

  const totalPaid   = payments.reduce((s, p) => s + paidAmountOf(p as any), 0);
  const totalAmount = payments.reduce((s, p) => s + (p.amount ?? 0), 0);
  const isFullyPaid = totalAmount > 0 && totalPaid >= totalAmount;

  const progressPercent = course?.progressPercent ?? 0;
  const completedLessons = course?.completedLessons ?? 0;
  const totalLessons = course?.totalLessons ?? 0;
  const xp = xpData?.xp ?? 0;
  const level = xpData?.level ?? 1;
  const levelName = LEVEL_NAMES[level] ?? "Novichok";
  const attendanceRate = dashboard?.attendanceRate ?? 0;

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-36 rounded-lg" />
        <div className="grid gap-4 md:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-24 rounded-lg" />)}
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          <Skeleton className="h-64 rounded-lg" />
          <Skeleton className="h-64 rounded-lg" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">

      {/* ── Hero ── */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-x-5 gap-y-4 p-5 md:p-6">
          {/* Identity */}
          <Avatar className="h-14 w-14 border shrink-0">
            <AvatarImage src={user?.photoUrl ?? undefined} />
            <AvatarFallback className="bg-muted text-lg font-semibold">
              {user?.firstName?.[0]}{user?.lastName?.[0]}
            </AvatarFallback>
          </Avatar>

          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Xush kelibsiz
            </p>
            <h1 className="mt-1 truncate text-xl font-semibold tracking-tight md:text-2xl">
              {user?.firstName} {user?.lastName}
            </h1>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {course?.title && (
                <Badge variant="outline" className="text-[11px] font-normal text-muted-foreground">
                  {course.title}
                </Badge>
              )}
              {course?.groupName && course.schedule && (
                <Badge variant="outline" className="text-[11px] font-normal text-muted-foreground">
                  {course.groupName} · {course.schedule}
                </Badge>
              )}
              {user?.city && (
                <Badge variant="outline" className="text-[11px] font-normal text-muted-foreground">
                  <MapPin className="mr-1 h-2.5 w-2.5" />
                  {user.city}
                </Badge>
              )}
              <Badge variant="outline" className="text-[11px] font-normal text-muted-foreground">
                Lv.{level} {levelName}
              </Badge>
            </div>
          </div>

          {/* Progress + counters */}
          <div className="hidden items-center gap-5 sm:flex">
            <div className="relative flex items-center justify-center">
              <ProgressRing percent={progressPercent} size={72} strokeWidth={6} />
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-sm font-semibold tabular-nums">{progressPercent}%</span>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="min-w-[90px] rounded-md border bg-muted/40 px-4 py-2 text-center">
                <div className="text-xs leading-none text-muted-foreground">Darslar</div>
                <div className="mt-1.5 text-lg font-semibold leading-none tabular-nums">
                  {completedLessons}
                  <span className="text-sm font-normal text-muted-foreground"> / {totalLessons}</span>
                </div>
              </div>
              <div className="min-w-[90px] rounded-md border bg-muted/40 px-4 py-2 text-center">
                <div className="text-xs leading-none text-muted-foreground">XP</div>
                <div className="mt-1.5 text-lg font-semibold leading-none tabular-nums">{xp}</div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ── Stat cards ── */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard
          href="/student/courses"
          icon={Zap}
          label="Progress"
          value={`${progressPercent}%`}
        />

        <StatCard
          href="/student/attendance"
          icon={Calendar}
          label="Davomat"
          value={`${attendanceRate}%`}
          valueClassName={
            attendanceRate >= 90
              ? "text-emerald-600 dark:text-emerald-500"
              : attendanceRate >= 70
                ? "text-amber-600 dark:text-amber-500"
                : "text-destructive"
          }
          sub={`${completedLessons}/${totalLessons} dars`}
        />

        <StatCard
          href="/student/achievements"
          icon={Star}
          label="Daraja"
          value={String(level)}
          sub={levelName}
        />

        <StatCard
          href="/student/payment"
          icon={CreditCard}
          label="Balans"
          value={isFullyPaid ? "To'liq to'langan" : `${formatMoney(totalPaid)} / ${formatMoney(totalAmount)}`}
          valueClassName={
            isFullyPaid
              ? "text-emerald-600 dark:text-emerald-500"
              : "text-amber-600 dark:text-amber-500"
          }
          sub="so'm"
        />
      </div>

      {/* ── My course + schedule ── */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Kurs kartasi */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Mening kursim</CardTitle>
              <Link href="/student/courses" className="flex items-center gap-1 text-xs text-primary hover:underline">
                Batafsil <ChevronRight className="h-3 w-3" />
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {course ? (
              <div className="space-y-4">
                <div className="rounded-lg bg-muted/50 p-4">
                  <div className="mb-1 text-sm font-semibold">{course.title}</div>
                  {course.description && (
                    <p className="line-clamp-2 text-xs text-muted-foreground">{course.description}</p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1"><BookOpen className="h-3 w-3" />{course.totalLessons} dars</span>
                    <span className="flex items-center gap-1"><Star className="h-3 w-3" />{course.modules.length} modul</span>
                    {course.schedule && <span>{course.schedule}</span>}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex justify-between text-xs text-muted-foreground">
                    <span>Umumiy progress</span>
                    <span className="font-medium tabular-nums text-foreground">{completedLessons}/{totalLessons}</span>
                  </div>
                  <Progress value={progressPercent} className="h-2" />
                  <div className="mt-1 text-right text-xs font-medium tabular-nums text-primary">{progressPercent}%</div>
                </div>

                {course.nextLesson && (
                  <Link href={`/student/lesson/${course.nextLesson.id}`}>
                    <div className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/30">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/10">
                        <BookOpen className="h-4 w-4 text-primary" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs text-muted-foreground">Keyingi dars</div>
                        <div className="truncate text-sm font-medium">{course.nextLesson.title}</div>
                      </div>
                      <ChevronRight className="ml-auto h-4 w-4 shrink-0 text-muted-foreground" />
                    </div>
                  </Link>
                )}
              </div>
            ) : (
              <div className="py-8 text-center text-sm text-muted-foreground">
                Kurs topilmadi
              </div>
            )}
          </CardContent>
        </Card>

        {/* Jadval + So'nggi baholar */}
        <div className="space-y-4">
          {/* Schedule summary */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Calendar className="h-4 w-4 text-primary" />
                  Dars jadvali
                </CardTitle>
                <Link href="/student/schedule" className="flex items-center gap-1 text-xs text-primary hover:underline">
                  Barchasi <ChevronRight className="h-3 w-3" />
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              {course?.schedule ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm">
                    <div className="h-2 w-2 shrink-0 rounded-full bg-primary" />
                    <span>{course.schedule}</span>
                  </div>
                  {course.startDate && (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <div className="h-2 w-2 shrink-0 rounded-full bg-muted-foreground/40" />
                      Boshlanish: {format(new Date(course.startDate), "dd.MM.yyyy")}
                    </div>
                  )}
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <div className="h-2 w-2 shrink-0 rounded-full bg-muted-foreground/40" />
                    Format: Onlayn
                  </div>
                </div>
              ) : (
                <div className="py-4 text-center text-sm text-muted-foreground">Jadval mavjud emas</div>
              )}
            </CardContent>
          </Card>

          {/* Recent grades */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">So'nggi baholar</CardTitle>
                <Link href="/student/grades" className="flex items-center gap-1 text-xs text-primary hover:underline">
                  Barchasi <ChevronRight className="h-3 w-3" />
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {dashboard?.recentGrades?.slice(0, 4).map((grade) => (
                  <div key={grade.id} className="flex items-center justify-between gap-3 border-b py-1.5 last:border-0">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{grade.subjectName}</div>
                      <div className="text-xs text-muted-foreground">{format(new Date(grade.date), "dd.MM.yyyy")}</div>
                    </div>
                    <div className={`shrink-0 text-lg font-semibold tabular-nums ${
                      grade.value >= 8
                        ? "text-emerald-600 dark:text-emerald-500"
                        : grade.value >= 5
                          ? "text-amber-600 dark:text-amber-500"
                          : "text-destructive"
                    }`}>
                      {grade.value}
                    </div>
                  </div>
                ))}
                {!dashboard?.recentGrades?.length && (
                  <div className="py-4 text-center text-sm text-muted-foreground">Hozircha baho yo'q</div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* ── Tasks + achievements ── */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Kutayotgan vazifalar */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-base">
                <BookMarked className="h-4 w-4" /> Vazifalar
              </CardTitle>
              <Link href="/student/homework" className="flex items-center gap-1 text-xs text-primary hover:underline">
                Barchasi <ChevronRight className="h-3 w-3" />
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {dashboard?.upcomingHomework?.length ? (
              <div className="space-y-3">
                {dashboard.upcomingHomework.slice(0, 4).map((hw) => (
                  <div key={hw.id} className="flex items-start justify-between gap-2 border-b pb-3 last:border-0 last:pb-0">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{hw.title}</div>
                      <div className="text-xs text-muted-foreground">{hw.subjectName}</div>
                    </div>
                    <Badge variant="outline" className="shrink-0 text-xs font-normal text-muted-foreground">
                      {format(new Date(hw.dueDate), "dd.MM")}
                    </Badge>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
                <CheckCircle2 className="h-8 w-8 text-emerald-600 dark:text-emerald-500" />
                <div className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
                  Barcha topshiriqlar topshirilgan!
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Yutuqlar */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-base">
                <Trophy className="h-4 w-4 text-amber-500" /> Yutuqlar
              </CardTitle>
              <Link href="/student/achievements" className="flex items-center gap-1 text-xs text-primary hover:underline">
                Barchasi <ChevronRight className="h-3 w-3" />
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {achievements && achievements.length > 0 ? (
              <>
                <div className="mb-3 flex justify-between text-xs text-muted-foreground">
                  <span>Olingan</span>
                  <span className="font-medium tabular-nums text-foreground">{earnedAchievements.length}/{achievements.length}</span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {achievements.slice(0, 8).map((a) => (
                    <div
                      key={a.id}
                      title={a.title}
                      className={`flex flex-col items-center rounded-md p-2 text-center ${
                        a.earned
                          ? "bg-secondary/30"
                          : "bg-muted/40 opacity-60"
                      }`}
                    >
                      {a.earned ? (
                        <span className="text-xl leading-none">{a.icon}</span>
                      ) : (
                        <Lock className="h-5 w-5 text-muted-foreground/50" aria-hidden />
                      )}
                      <span className="mt-1 line-clamp-1 text-[10px] text-muted-foreground">{a.title}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="py-8 text-center text-sm text-muted-foreground">
                Yutuqlar topilmadi
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Kelayotgan imtihonlar */}
      {(dashboard?.upcomingExams?.length ?? 0) > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-base">
                <ClipboardList className="h-4 w-4" /> Kelayotgan imtihonlar
              </CardTitle>
              <Link href="/student/exams" className="flex items-center gap-1 text-xs text-primary hover:underline">
                Barchasi <ChevronRight className="h-3 w-3" />
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {dashboard?.upcomingExams?.slice(0, 3).map((exam) => (
                <div key={exam.id} className="flex items-center gap-3 rounded-lg border p-3">
                  <div className="w-12 shrink-0 rounded-md border bg-muted/40 p-1.5 text-center">
                    <div className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                      {format(new Date(exam.examDate), "MMM")}
                    </div>
                    <div className="text-lg font-semibold leading-none tabular-nums">
                      {format(new Date(exam.examDate), "d")}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{exam.title}</div>
                    <div className="text-xs text-muted-foreground">{exam.subjectName}</div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function StatCard({
  href,
  icon: Icon,
  label,
  value,
  sub,
  valueClassName,
}: {
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  sub?: string;
  valueClassName?: string;
}) {
  return (
    <Link href={href}>
      <Card className="cursor-pointer transition-shadow hover:shadow-md">
        <CardContent className="p-4">
          <div className="mb-2 flex items-center gap-2">
            <Icon className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-xs text-muted-foreground">{label}</span>
          </div>
          <div className={`text-2xl font-semibold tracking-tight tabular-nums ${valueClassName ?? "text-foreground"}`}>
            {value}
          </div>
          {sub && <div className="mt-0.5 text-xs text-muted-foreground">{sub}</div>}
        </CardContent>
      </Card>
    </Link>
  );
}
