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
  TrendingUp, CheckCircle2, BookOpen, ChevronRight,
  MapPin, CreditCard, Zap,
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
        stroke="rgba(255,255,255,0.2)"
        strokeWidth={strokeWidth}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="white"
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
        <Skeleton className="h-36 rounded-2xl" />
        <div className="grid gap-4 md:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-28 rounded-xl" />)}
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          <Skeleton className="h-64 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">

      {/* ── HERO BANNER ────────────────────────────────────────────────── */}
      <div className="relative rounded-2xl overflow-hidden bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 text-white shadow-lg">
        {/* subtle pattern overlay */}
        <div className="absolute inset-0 opacity-10"
          style={{
            backgroundImage:
              "radial-gradient(circle at 20% 50%, white 1px, transparent 1px), radial-gradient(circle at 80% 20%, white 1px, transparent 1px)",
            backgroundSize: "40px 40px",
          }}
        />

        <div className="relative z-10 p-5 md:p-7">
          <div className="flex items-center gap-4">
            {/* Avatar */}
            <Avatar className="h-14 w-14 border-2 border-white/40 shrink-0">
              <AvatarImage src={user?.photoUrl ?? undefined} />
              <AvatarFallback className="bg-white/20 text-white text-xl font-bold">
                {user?.firstName?.[0]}{user?.lastName?.[0]}
              </AvatarFallback>
            </Avatar>

            {/* Name + badges */}
            <div className="flex-1 min-w-0">
              <p className="text-white/70 text-sm mb-0.5">Xush kelibsiz!</p>
              <h1 className="text-xl md:text-2xl font-extrabold tracking-wide uppercase truncate leading-tight">
                {user?.lastName} {user?.firstName}
              </h1>
              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                {course?.title && (
                  <Badge className="bg-white/20 text-white border-white/30 text-[11px] font-normal hover:bg-white/30">
                    {course.title}
                  </Badge>
                )}
                {course?.groupName && course.schedule && (
                  <Badge className="bg-white/20 text-white border-white/30 text-[11px] font-normal hover:bg-white/30">
                    {course.groupName} · {course.schedule}
                  </Badge>
                )}
                {user?.city && (
                  <Badge className="bg-white/20 text-white border-white/30 text-[11px] font-normal hover:bg-white/30">
                    <MapPin className="w-2.5 h-2.5 mr-1" />
                    {user.city}
                  </Badge>
                )}
                <Badge className="bg-white/20 text-white border-white/30 text-[11px] font-normal hover:bg-white/30">
                  🌱 Lv.{level} {levelName}
                </Badge>
              </div>
            </div>

            {/* Right side: circular progress + counters */}
            <div className="hidden sm:flex items-center gap-4 shrink-0">
              {/* Circular progress */}
              <div className="relative flex items-center justify-center">
                <ProgressRing percent={progressPercent} size={76} strokeWidth={7} />
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-sm font-bold">{progressPercent}%</span>
                </div>
              </div>

              {/* Counters */}
              <div className="flex flex-col gap-2">
                <div className="bg-white/20 rounded-xl px-4 py-2 text-center min-w-[90px]">
                  <div className="text-xs text-white/70 leading-none mb-1">Darslar</div>
                  <div className="text-xl font-bold leading-none">{completedLessons}</div>
                  <div className="text-[10px] text-white/60 mt-0.5">dan {totalLessons}</div>
                </div>
                <div className="bg-white/20 rounded-xl px-4 py-2 text-center min-w-[90px]">
                  <div className="text-xs text-white/70 leading-none mb-1">XP</div>
                  <div className="text-xl font-bold leading-none">{xp}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── STAT CARDS ─────────────────────────────────────────────────── */}
      <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
        {/* Progress */}
        <Link href="/student/courses">
          <Card className="hover:shadow-md transition-shadow cursor-pointer border-l-4 border-l-blue-500">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-1">
                <TrendingUp className="w-4 h-4 text-blue-500" />
                <span className="text-xs text-muted-foreground">Progress</span>
              </div>
              <div className="text-2xl font-bold font-serif text-blue-600">{progressPercent}%</div>
            </CardContent>
          </Card>
        </Link>

        {/* Attendance */}
        <Link href="/student/attendance">
          <Card className="hover:shadow-md transition-shadow cursor-pointer border-l-4 border-l-green-500">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-1">
                <Calendar className="w-4 h-4 text-green-500" />
                <span className="text-xs text-muted-foreground">Davomat</span>
              </div>
              <div className={`text-2xl font-bold font-serif ${
                attendanceRate >= 90 ? "text-green-600" : attendanceRate >= 70 ? "text-yellow-600" : "text-destructive"
              }`}>
                {attendanceRate}%
              </div>
              {dashboard?.totalLessons != null && (
                <div className="text-xs text-muted-foreground mt-0.5">
                  0 dan {dashboard.totalLessons} dars
                </div>
              )}
            </CardContent>
          </Card>
        </Link>

        {/* Level */}
        <Link href="/student/achievements">
          <Card className="hover:shadow-md transition-shadow cursor-pointer border-l-4 border-l-violet-500">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-1">
                <Zap className="w-4 h-4 text-violet-500" />
                <span className="text-xs text-muted-foreground">Daraja</span>
              </div>
              <div className="text-2xl font-bold font-serif text-violet-600">{level}</div>
              <div className="text-xs text-muted-foreground mt-0.5">🌱 {levelName}</div>
            </CardContent>
          </Card>
        </Link>

        {/* Balance */}
        <Link href="/student/payment">
          <Card className={`hover:shadow-md transition-shadow cursor-pointer border-l-4 ${
            isFullyPaid ? "border-l-emerald-500" : "border-l-orange-400"
          }`}>
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-1">
                <CreditCard className={`w-4 h-4 ${isFullyPaid ? "text-emerald-500" : "text-orange-400"}`} />
                <span className="text-xs text-muted-foreground">Balans</span>
              </div>
              {isFullyPaid ? (
                <>
                  <div className="text-sm font-bold text-emerald-600">To'liq to'langan</div>
                  <div className="text-xs text-muted-foreground mt-0.5">{formatMoney(totalAmount)} so'm</div>
                </>
              ) : (
                <>
                  <div className="text-sm font-bold text-orange-500">
                    {formatMoney(totalPaid)} / {formatMoney(totalAmount)}
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5">so'm</div>
                </>
              )}
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* ── MY COURSE + SCHEDULE ────────────────────────────────────────── */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Kurs kartasi */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Mening kursim</CardTitle>
              <Link href="/student/courses" className="text-xs text-primary flex items-center gap-1 hover:underline">
                Batafsil <ChevronRight className="w-3 h-3" />
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {course ? (
              <div className="space-y-4">
                <div className="rounded-xl bg-muted/50 p-4">
                  <div className="font-semibold text-sm mb-1">{course.title}</div>
                  {course.description && (
                    <p className="text-xs text-muted-foreground line-clamp-2">{course.description}</p>
                  )}
                  <div className="flex flex-wrap gap-3 mt-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1"><BookOpen className="w-3 h-3" />{course.totalLessons} dars</span>
                    <span className="flex items-center gap-1"><Star className="w-3 h-3" />{course.modules.length} modul</span>
                    {course.schedule && <span>{course.schedule}</span>}
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs text-muted-foreground mb-1.5">
                    <span>Umumiy progress</span>
                    <span className="font-medium text-foreground">{completedLessons}/{totalLessons}</span>
                  </div>
                  <Progress value={progressPercent} className="h-2.5" />
                  <div className="text-right text-xs text-primary font-medium mt-1">{progressPercent}%</div>
                </div>

                {course.nextLesson && (
                  <Link href={`/student/lesson/${course.nextLesson.id}`}>
                    <div className="border rounded-lg p-3 flex items-center gap-3 hover:bg-muted/30 transition-colors cursor-pointer">
                      <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                        <BookOpen className="w-4 h-4 text-primary" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs text-muted-foreground">Keyingi dars</div>
                        <div className="text-sm font-medium truncate">{course.nextLesson.title}</div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-muted-foreground ml-auto shrink-0" />
                    </div>
                  </Link>
                )}
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground text-sm">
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
                <CardTitle className="text-base flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-primary" />
                  Dars jadvali
                </CardTitle>
                <Link href="/student/schedule" className="text-xs text-primary flex items-center gap-1 hover:underline">
                  Barchasi <ChevronRight className="w-3 h-3" />
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              {course?.schedule ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm">
                    <div className="w-2 h-2 rounded-full bg-primary shrink-0" />
                    <span>{course.schedule}</span>
                  </div>
                  {course.startDate && (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <div className="w-2 h-2 rounded-full bg-muted-foreground/40 shrink-0" />
                      Boshlanish: {format(new Date(course.startDate), "dd.MM.yyyy")}
                    </div>
                  )}
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <div className="w-2 h-2 rounded-full bg-muted-foreground/40 shrink-0" />
                    Format: Onlayn
                  </div>
                </div>
              ) : (
                <div className="text-sm text-muted-foreground text-center py-4">Jadval mavjud emas</div>
              )}
            </CardContent>
          </Card>

          {/* Recent grades */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">So'nggi baholar</CardTitle>
                <Link href="/student/grades" className="text-xs text-primary flex items-center gap-1 hover:underline">
                  Barchasi <ChevronRight className="w-3 h-3" />
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {dashboard?.recentGrades?.slice(0, 4).map((grade) => (
                  <div key={grade.id} className="flex items-center justify-between gap-3 py-1.5 border-b last:border-0">
                    <div className="min-w-0">
                      <div className="font-medium text-sm truncate">{grade.subjectName}</div>
                      <div className="text-xs text-muted-foreground">{format(new Date(grade.date), "dd.MM.yyyy")}</div>
                    </div>
                    <div className={`text-xl font-bold font-serif shrink-0 ${
                      grade.value >= 8 ? "text-green-600" : grade.value >= 5 ? "text-yellow-600" : "text-destructive"
                    }`}>
                      {grade.value}
                    </div>
                  </div>
                ))}
                {!dashboard?.recentGrades?.length && (
                  <div className="text-center text-sm text-muted-foreground py-4">Hozircha baho yo'q</div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* ── TASKS + ACHIEVEMENTS ────────────────────────────────────────── */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Kutayotgan vazifalar */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <BookMarked className="w-4 h-4" /> Vazifalar
              </CardTitle>
              <Link href="/student/homework" className="text-xs text-primary flex items-center gap-1 hover:underline">
                Barchasi <ChevronRight className="w-3 h-3" />
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {dashboard?.upcomingHomework?.length ? (
              <div className="space-y-3">
                {dashboard.upcomingHomework.slice(0, 4).map((hw) => (
                  <div key={hw.id} className="flex items-start justify-between gap-2 border-b pb-3 last:border-0 last:pb-0">
                    <div className="min-w-0">
                      <div className="font-medium text-sm truncate">{hw.title}</div>
                      <div className="text-xs text-muted-foreground">{hw.subjectName}</div>
                    </div>
                    <Badge variant="destructive" className="text-xs shrink-0 font-normal">
                      {format(new Date(hw.dueDate), "dd.MM")}
                    </Badge>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-8 gap-2 text-center">
                <CheckCircle2 className="w-8 h-8 text-green-500" />
                <div className="text-sm font-medium text-green-700 dark:text-green-400">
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
              <CardTitle className="text-base flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-500" /> Yutuqlar
              </CardTitle>
              <Link href="/student/achievements" className="text-xs text-primary flex items-center gap-1 hover:underline">
                Barchasi <ChevronRight className="w-3 h-3" />
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {achievements && achievements.length > 0 ? (
              <>
                <div className="flex justify-between text-xs text-muted-foreground mb-3">
                  <span>Olingan</span>
                  <span className="font-medium text-foreground">{earnedAchievements.length}/{achievements.length}</span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {achievements.slice(0, 8).map((a) => (
                    <div
                      key={a.id}
                      title={a.title}
                      className={`flex flex-col items-center p-2 rounded-xl text-center transition-all ${
                        a.earned
                          ? "bg-yellow-50 dark:bg-yellow-950/30"
                          : "bg-muted/40 grayscale opacity-50"
                      }`}
                    >
                      <span className="text-xl">{a.earned ? a.icon : "🔒"}</span>
                      <span className="text-[9px] text-muted-foreground mt-0.5 line-clamp-1">{a.title}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="text-center py-8 text-muted-foreground text-sm">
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
              <CardTitle className="text-base flex items-center gap-2">
                <ClipboardList className="w-4 h-4" /> Kelayotgan imtihonlar
              </CardTitle>
              <Link href="/student/exams" className="text-xs text-primary flex items-center gap-1 hover:underline">
                Barchasi <ChevronRight className="w-3 h-3" />
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {dashboard?.upcomingExams?.slice(0, 3).map((exam) => (
                <div key={exam.id} className="flex items-center gap-3 border rounded-lg p-3">
                  <div className="w-12 text-center bg-primary/10 rounded-lg p-1.5 shrink-0">
                    <div className="text-[9px] uppercase font-medium text-primary">
                      {format(new Date(exam.examDate), "MMM")}
                    </div>
                    <div className="text-lg font-bold font-serif text-primary">
                      {format(new Date(exam.examDate), "d")}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="font-medium text-sm truncate">{exam.title}</div>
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
