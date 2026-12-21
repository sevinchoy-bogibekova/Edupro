import { useStudentAchievements, useStudentXp } from "@/lib/student-api";
import { useListAttendance, useListHomework } from "@workspace/api-client-react";
import { useGroupLeaderboard } from "@workspace/api-client-react";
import { useAuth } from "@/components/auth-provider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Trophy, Lock, Star, Flame, BookOpen, Calendar, BookMarked, Zap, Crown } from "lucide-react";
import { format } from "date-fns";

function AchievementCard({
  icon, title, description, xpReward, earned, earnedAt,
}: {
  icon: string; title: string; description: string;
  xpReward: number; earned: boolean; earnedAt: string | null;
}) {
  return (
    <Card className={`relative transition-all duration-200 ${
      earned
        ? "border-yellow-400/60 bg-yellow-50/50 dark:bg-yellow-950/20 shadow-sm"
        : "border-border/50 opacity-60 grayscale"
    }`}>
      <CardContent className="p-5">
        <div className="flex items-start gap-4">
          <div className={`text-3xl w-14 h-14 flex items-center justify-center rounded-xl shrink-0 ${
            earned ? "bg-yellow-100 dark:bg-yellow-900/40" : "bg-muted"
          }`}>
            {earned ? icon : <Lock className="w-6 h-6 text-muted-foreground" />}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-semibold text-sm">{title}</h3>
              {earned && (
                <Badge variant="secondary" className="bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-300 text-xs">
                  ✓ Olindi
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{description}</p>
            <div className="flex items-center justify-between mt-2">
              <span className="text-xs font-medium text-amber-600 dark:text-amber-400 flex items-center gap-1">
                <Star className="w-3 h-3" /> +{xpReward} XP
              </span>
              {earned && earnedAt && (
                <span className="text-xs text-muted-foreground">
                  {format(new Date(earnedAt), "dd.MM.yyyy")}
                </span>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function calcStreak(attendance: { date: string; status: string }[]): { current: number; best: number } {
  if (!attendance.length) return { current: 0, best: 0 };
  const sorted = [...attendance]
    .filter((a) => a.status === "present" || a.status === "late")
    .map((a) => a.date)
    .sort();

  let current = 0, best = 0, streak = 0;
  let prev: string | null = null;
  for (const d of sorted) {
    if (prev) {
      const diff = (new Date(d).getTime() - new Date(prev).getTime()) / 86400000;
      if (diff === 1) { streak++; }
      else { streak = 1; }
    } else { streak = 1; }
    if (streak > best) best = streak;
    prev = d;
  }
  // current streak: count from end of sorted list
  current = 0;
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (i === sorted.length - 1) { current = 1; continue; }
    const diff = (new Date(sorted[i + 1]!).getTime() - new Date(sorted[i]!).getTime()) / 86400000;
    if (diff === 1) current++;
    else break;
  }
  return { current, best };
}

const LEVEL_NAMES: Record<number, string> = {
  1: "Novichok", 2: "O'quvchi", 3: "Talaba", 4: "Mutaxassis", 5: "Expert",
};

export default function StudentAchievementsPage() {
  const { user } = useAuth();
  const { data: achievements, isLoading: achLoading } = useStudentAchievements();
  const { data: xp, isLoading: xpLoading } = useStudentXp();
  const { data: attendance = [] } = useListAttendance(
    user?.profileId ? { studentId: String(user.profileId) as any } : undefined,
  );
  const { data: leaderboard = [], isLoading: lbLoading } = useGroupLeaderboard();

  const earned = achievements?.filter((a) => a.earned) ?? [];
  const locked = achievements?.filter((a) => !a.earned) ?? [];
  const total = achievements?.length ?? 0;
  const earnedCount = earned.length;

  const completedLessons = 0; // from course data if available
  const hwSubmitted = 0;
  const attendanceCount = (attendance as any[]).filter(
    (a) => a.status === "present" || a.status === "late",
  ).length;
  const streak = calcStreak(attendance as any[]);

  const level = xp?.level ?? 1;
  const levelName = LEVEL_NAMES[level] ?? "Expert";
  const levelProgress = xp?.levelProgress ?? 0;
  const xpForNextLevel = xp?.xpForNextLevel ?? 500;
  const levelProgressPercent = xp?.levelProgressPercent ?? 0;

  const myStudentId = user?.profileId;

  if (achLoading || xpLoading) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-serif font-bold">Yutuqlar</h1>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-serif font-bold tracking-tight">Yutuqlar</h1>
        <p className="text-muted-foreground mt-1">Gamifikatsiya — har bir qadam mukofotlanadi</p>
      </div>

      {/* Level card */}
      <Card className="border-primary/30 bg-gradient-to-br from-primary/10 to-primary/5">
        <CardContent className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-xl bg-primary/20 flex items-center justify-center">
                <Zap className="h-6 w-6 text-primary" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Daraja</div>
                <div className="text-2xl font-bold font-serif text-primary">
                  Lv.{level} <span className="text-base font-medium">{levelName}</span>
                </div>
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-muted-foreground">Jami XP</div>
              <div className="text-xl font-bold font-serif">{xp?.xp ?? 0}</div>
            </div>
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>{levelProgress} XP</span>
              <span>Lv.{level + 1} uchun {xpForNextLevel} XP</span>
            </div>
            <Progress value={levelProgressPercent} className="h-2.5" />
          </div>
          <div className="grid grid-cols-4 gap-2 pt-1">
            {[
              { icon: BookOpen,   label: "Darslar",  value: completedLessons },
              { icon: Calendar,   label: "Davomat",  value: attendanceCount  },
              { icon: BookMarked, label: "Vazifalar", value: hwSubmitted     },
              { icon: Flame,      label: "Streak",   value: streak.current   },
            ].map(({ icon: Icon, label, value }) => (
              <div key={label} className="text-center bg-background/60 rounded-lg p-2">
                <Icon className="h-4 w-4 mx-auto text-muted-foreground mb-1" />
                <div className="text-lg font-bold font-serif">{value}</div>
                <div className="text-[10px] text-muted-foreground">{label}</div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Streak card */}
      <Card>
        <CardContent className="p-5">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-10 w-10 rounded-xl bg-orange-100 dark:bg-orange-900/30 flex items-center justify-center">
              <Flame className="h-5 w-5 text-orange-500" />
            </div>
            <div>
              <h3 className="font-semibold">Faollik streaki</h3>
              <p className="text-xs text-muted-foreground">Har kun dars o'tib, streak va bonus XP ol!</p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="text-center p-4 rounded-xl bg-muted/50">
              <div className="text-3xl font-bold font-serif text-orange-500 flex items-center justify-center gap-1">
                <Flame className="h-6 w-6" />{streak.current}
              </div>
              <div className="text-xs text-muted-foreground mt-1">Joriy streak</div>
            </div>
            <div className="text-center p-4 rounded-xl bg-muted/50">
              <div className="text-3xl font-bold font-serif text-amber-500">{streak.best}</div>
              <div className="text-xs text-muted-foreground mt-1">Eng yaxshi natija</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* All achievements */}
      <div>
        <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
          <Trophy className="w-5 h-5 text-yellow-500" />
          Barcha yutuqlar
          <span className="text-sm font-normal text-muted-foreground ml-1">{earnedCount}/{total}</span>
        </h2>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {[...earned, ...locked].map(({ key: _achievementKey, ...a }) => (
            <AchievementCard key={a.id} {...a} />
          ))}
        </div>
      </div>

      {/* Group leaderboard */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Crown className="h-5 w-5 text-yellow-500" />
            Guruh reytingi
          </CardTitle>
        </CardHeader>
        <CardContent>
          {lbLoading ? (
            <p className="text-sm text-muted-foreground text-center py-4">Yuklanmoqda...</p>
          ) : leaderboard.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">Guruh topilmadi.</p>
          ) : (
            <div className="space-y-2">
              {leaderboard.map((entry) => {
                const isMe = entry.studentId === myStudentId;
                return (
                  <div key={entry.studentId}
                    className={`flex items-center gap-3 p-3 rounded-xl ${
                      isMe ? "bg-primary/10 border border-primary/30" : "bg-muted/30"
                    }`}>
                    <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                      entry.rank === 1 ? "bg-yellow-400 text-yellow-900" :
                      entry.rank === 2 ? "bg-slate-300 text-slate-700" :
                      entry.rank === 3 ? "bg-amber-600 text-white" :
                      "bg-muted text-muted-foreground"
                    }`}>
                      {entry.rank}
                    </div>
                    <Avatar className="h-8 w-8 shrink-0">
                      <AvatarFallback className="text-xs">
                        {entry.firstName[0]}{entry.lastName[0]}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-medium truncate ${isMe ? "text-primary" : ""}`}>
                        {entry.firstName} {entry.lastName}
                        {isMe && <span className="text-xs font-normal ml-1">(Siz)</span>}
                      </p>
                    </div>
                    <div className="text-sm font-bold font-serif text-amber-600 dark:text-amber-400 shrink-0">
                      {entry.score} XP
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
