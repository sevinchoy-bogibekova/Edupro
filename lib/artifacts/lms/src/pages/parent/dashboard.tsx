import { useQuery } from "@tanstack/react-query";
import { useGetParentDashboard, useListGrades, useListAttendance } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardFooter } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import {
  GraduationCap, AlertTriangle, Calendar, FileText, ChevronRight,
  Award, CheckCircle2, XCircle, Clock, CalendarDays, Users
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type Meeting = {
  id: number;
  groupId: number;
  groupName: string | null;
  title: string;
  meetingDate: string;
  meetingTime: string;
  location: string | null;
};

const paymentStatusLabels: Record<string, string> = {
  paid: "To'langan",
  partial: "Qisman",
  unpaid: "To'lanmagan",
  exempt: "To'lov shart emas",
  deferred: "1 oy qarzdor",
};

const paymentStatusColors: Record<string, string> = {
  paid: "bg-green-100 text-green-700",
  partial: "bg-yellow-100 text-yellow-700",
  unpaid: "bg-destructive/10 text-destructive",
  exempt: "bg-slate-100 text-slate-700",
  deferred: "bg-blue-100 text-blue-700",
};

const attendanceStatusConfig: Record<string, { label: string; className: string }> = {
  present: { label: "Keldi", className: "bg-green-100 text-green-700" },
  absent: { label: "Kelmadi", className: "bg-destructive/10 text-destructive" },
  late: { label: "Kechikdi", className: "bg-yellow-100 text-yellow-700" },
  excused: { label: "Sababli", className: "bg-slate-100 text-slate-700" },
};

function ChildCard({ child, meetings }: { child: any; meetings: Meeting[] | undefined }) {
  const { data: grades } = useListGrades({ studentId: child.id });
  const { data: attendance } = useListAttendance({ studentId: child.id });

  const recentGrades = [...(grades ?? [])].sort((a, b) => (a.date > b.date ? -1 : 1)).slice(0, 5);
  const recentAttendance = [...(attendance ?? [])].sort((a, b) => (a.date > b.date ? -1 : 1)).slice(0, 7);

  const today = new Date().toISOString().split("T")[0];
  const upcomingMeetings = (meetings ?? [])
    .filter((m) => m.groupId === child.groupId && m.meetingDate >= today)
    .sort((a, b) => a.meetingDate.localeCompare(b.meetingDate));

  return (
    <Card className="flex flex-col overflow-hidden">
      {/* Header */}
      <div className="bg-primary/5 p-6 flex flex-col items-center justify-center text-center border-b">
        <Avatar className="h-20 w-20 border-4 border-background mb-4 shadow-sm">
          <AvatarImage src={child.photoUrl || undefined} />
          <AvatarFallback className="text-lg">{child.firstName?.[0] ?? "?"}{child.lastName?.[0] ?? "?"}</AvatarFallback>
        </Avatar>
        <h3 className="text-xl font-bold font-serif">{child.firstName} {child.lastName}</h3>
        <p className="text-sm text-muted-foreground">{child.groupName || "Guruh tayinlanmagan"}</p>
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-3 divide-x border-b">
        <div className="p-3 text-center">
          <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">O'rt. baho</div>
          <div className="text-xl font-bold text-primary">{child.avgGrade?.toFixed(1) || "—"}</div>
        </div>
        <div className="p-3 text-center">
          <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Davomat</div>
          <div className="text-xl font-bold">{child.attendanceRate}%</div>
        </div>
        <div className="p-3 text-center">
          <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">To'lov</div>
          <span className={`text-xs font-bold px-1.5 py-0.5 rounded uppercase ${paymentStatusColors[child.paymentStatus || ""] || "bg-muted text-muted-foreground"}`}>
            {paymentStatusLabels[child.paymentStatus || ""] || "—"}
          </span>
        </div>
      </div>

      {/* Tabs */}
      <CardContent className="p-0 flex-1">
        <Tabs defaultValue="grades" className="w-full">
          <TabsList className="w-full rounded-none border-b h-9">
            <TabsTrigger value="grades" className="flex-1 text-xs h-full rounded-none">Baholar</TabsTrigger>
            <TabsTrigger value="attendance" className="flex-1 text-xs h-full rounded-none">Davomat</TabsTrigger>
            <TabsTrigger value="info" className="flex-1 text-xs h-full rounded-none">Boshqa</TabsTrigger>
          </TabsList>

          {/* Grades tab */}
          <TabsContent value="grades" className="p-4 m-0 space-y-2">
            {recentGrades.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">Baholar yo'q.</p>
            ) : recentGrades.map((g) => (
              <div key={g.id} className="flex items-center justify-between border-b pb-2 last:border-0 last:pb-0">
                <div>
                  <p className="text-sm font-medium">{g.subjectName}</p>
                  <p className="text-xs text-muted-foreground">{format(new Date(g.date), "dd.MM.yyyy")}</p>
                </div>
                <span className={`font-bold text-lg font-serif ${g.value >= 8 ? "text-green-600" : g.value >= 5 ? "text-yellow-600" : "text-destructive"}`}>
                  {g.value}
                </span>
              </div>
            ))}
          </TabsContent>

          {/* Attendance tab */}
          <TabsContent value="attendance" className="p-4 m-0 space-y-2">
            {recentAttendance.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">Davomat ma'lumoti yo'q.</p>
            ) : recentAttendance.map((a) => {
              const cfg = attendanceStatusConfig[a.status] ?? attendanceStatusConfig.present;
              return (
                <div key={a.id} className="flex items-center justify-between border-b pb-2 last:border-0 last:pb-0">
                  <span className="text-sm">{format(new Date(a.date + "T00:00:00"), "dd.MM.yyyy")}</span>
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${cfg.className}`}>{cfg.label}</span>
                </div>
              );
            })}
          </TabsContent>

          {/* Info tab */}
          <TabsContent value="info" className="p-4 m-0 space-y-3">
            {/* Completed exams with scores */}
            {child.completedExams && child.completedExams.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 flex items-center gap-1">
                  <Award className="h-3.5 w-3.5" /> Imtihon natijalari
                </p>
                {child.completedExams.slice(0, 3).map((exam: any) => (
                  <div key={exam.id} className="bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-800 rounded p-2 text-sm flex justify-between items-center mb-1">
                    <div className="min-w-0">
                      <span className="font-medium truncate block">{exam.title}</span>
                      <span className="text-xs text-muted-foreground">{format(new Date(exam.examDate + "T00:00:00"), "dd.MM.yyyy")}</span>
                    </div>
                    <div className="text-right shrink-0 ml-2">
                      <span className={`font-bold text-base ${(exam.myScore / exam.maxScore) >= 0.7 ? "text-green-600" : (exam.myScore / exam.maxScore) >= 0.4 ? "text-yellow-600" : "text-destructive"}`}>
                        {exam.myScore}
                      </span>
                      <span className="text-xs text-muted-foreground">/{exam.maxScore}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Upcoming exams (future, no score yet) */}
            {child.upcomingExams && child.upcomingExams.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" /> Kelayotgan imtihonlar
                </p>
                {child.upcomingExams.slice(0, 2).map((exam: any) => (
                  <div key={exam.id} className="bg-muted/50 rounded p-2 text-sm flex justify-between mb-1">
                    <span className="font-medium truncate">{exam.title}</span>
                    <span className="text-xs shrink-0 ml-2 text-primary font-medium">{format(new Date(exam.examDate + "T00:00:00"), "dd.MM")}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Complaints */}
            {child.recentComplaints && child.recentComplaints.length > 0 && (
              <div className="bg-destructive/10 border border-destructive/20 text-destructive p-3 rounded text-sm flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold block">Shikoyat</span>
                  <span className="text-xs opacity-90 line-clamp-2">{child.recentComplaints[0].text}</span>
                </div>
              </div>
            )}

            {/* Meetings */}
            {upcomingMeetings.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 flex items-center gap-1">
                  <Users className="h-3.5 w-3.5" /> Ota-onalar majlisi
                </p>
                {upcomingMeetings.slice(0, 2).map((m) => (
                  <div key={m.id} className="bg-primary/5 border border-primary/20 rounded p-2 text-sm mb-1">
                    <p className="font-medium">{m.title}</p>
                    <p className="text-xs text-muted-foreground flex items-center gap-2 mt-0.5">
                      <CalendarDays className="h-3 w-3" />
                      {format(new Date(m.meetingDate + "T00:00:00"), "dd.MM.yyyy")} soat {m.meetingTime}
                      {m.location && ` • ${m.location}`}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {!child.completedExams?.length && !child.upcomingExams?.length && !child.recentComplaints?.length && upcomingMeetings.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-4">Hozircha ma'lumot yo'q.</p>
            )}
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}

export default function ParentDashboardPage() {
  const { data: dashboard, isLoading } = useGetParentDashboard();

  const { data: meetings } = useQuery<Meeting[]>({
    queryKey: ["meetings"],
    queryFn: async () => {
      const r = await fetch("/api/meetings", { credentials: "include" });
      if (!r.ok) return [];
      return r.json();
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-serif font-bold tracking-tight">Farzandlar ko'rinishi</h1>
        <div className="grid gap-4 grid-cols-2 xl:grid-cols-3">
          {[1, 2].map((i) => <Skeleton key={i} className="h-[500px] rounded-xl" />)}
        </div>
      </div>
    );
  }

  if (!dashboard) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-serif font-bold tracking-tight">Farzandlar ko'rinishi</h1>
        <div className="py-12 text-center border border-dashed rounded-lg text-muted-foreground">
          Ma'lumotlar yuklanmadi. Sahifani yangilang.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-serif font-bold tracking-tight">Farzandlar ko'rinishi</h1>
        <p className="text-muted-foreground mt-1">Akademik rivojlanish va faoliyatni kuzating.</p>
      </div>

      <div className="grid gap-4 grid-cols-2 xl:grid-cols-3">
        {dashboard?.children?.map((child) => (
          <ChildCard key={child.id} child={child} meetings={meetings} />
        ))}
        {!dashboard?.children?.length && (
          <div className="col-span-full p-12 text-center border rounded-xl border-dashed">
            <GraduationCap className="h-12 w-12 text-muted-foreground mx-auto mb-4 opacity-50" />
            <h3 className="text-lg font-medium text-foreground mb-1">Farzandlar bog'lanmagan</h3>
            <p className="text-muted-foreground">Hisobingizni farzandlaringizga bog'lash uchun ma'muriyat bilan bog'laning.</p>
          </div>
        )}
      </div>
    </div>
  );
}
