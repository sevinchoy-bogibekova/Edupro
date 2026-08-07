import { useAuth } from "@/components/auth-provider";
import { useGetStudentDashboard, useListExams } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { ClipboardList, CalendarClock, Clock } from "lucide-react";
import { format, differenceInCalendarDays } from "date-fns";

export default function StudentExamsPage() {
  const { user } = useAuth();
  const { data: dashboard, isLoading: dashboardLoading } = useGetStudentDashboard();
  const { data: allExams, isLoading: examsLoading } = useListExams(
    user?.profileId ? { studentId: user.profileId } : {},
  );

  const isLoading = dashboardLoading || examsLoading;

  // Scope exams to the student's own group (dashboard already filters by their group on the backend).
  const myGroupExamIds = new Set((dashboard?.upcomingExams ?? []).map((e: any) => e.id));
  const myExams = (allExams ?? []).filter((e: any) => myGroupExamIds.has(e.id));

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const upcoming = myExams
    .filter((e: any) => new Date(e.examDate) >= today)
    .sort((a: any, b: any) => a.examDate.localeCompare(b.examDate));
  const past = myExams
    .filter((e: any) => new Date(e.examDate) < today)
    .sort((a: any, b: any) => b.examDate.localeCompare(a.examDate));

  const nextExam = upcoming[0];

  if (isLoading) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-serif font-bold tracking-tight">Imtihonlar</h1>
        <Skeleton className="h-32 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-serif font-bold tracking-tight">Imtihonlar</h1>
        <p className="text-muted-foreground mt-1">Guruhingiz uchun rejalashtirilgan imtihonlar.</p>
      </div>

      {nextExam ? (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="p-6 flex items-center gap-5">
            <div className="h-16 w-16 rounded-xl bg-primary text-primary-foreground flex flex-col items-center justify-center shrink-0">
              <span className="text-[10px] uppercase font-medium">{format(new Date(nextExam.examDate), "MMM")}</span>
              <span className="text-2xl font-bold font-serif leading-none">{format(new Date(nextExam.examDate), "d")}</span>
            </div>
            <div className="flex-1">
              <p className="text-xs font-semibold text-primary uppercase tracking-wider mb-1">Yaqinlashib kelayotgan imtihon</p>
              <h3 className="text-xl font-serif font-bold">{nextExam.title}</h3>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-sm text-muted-foreground">
                <span className="flex items-center gap-1"><CalendarClock className="h-3.5 w-3.5" /> {format(new Date(nextExam.examDate), "dd.MM.yyyy")}</span>
                {nextExam.examTime && <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> soat {nextExam.examTime}</span>}
                {nextExam.subjectName && <span>{nextExam.subjectName}</span>}
                <span>
                  {(() => {
                    const days = differenceInCalendarDays(new Date(nextExam.examDate), today);
                    if (days === 0) return "Bugun";
                    if (days === 1) return "Ertaga";
                    return `${days} kundan so'ng`;
                  })()}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-dashed">
          <CardContent className="p-8 text-center">
            <ClipboardList className="h-10 w-10 text-muted-foreground mx-auto mb-3 opacity-50" />
            <p className="text-muted-foreground">Yaqin orada imtihon rejalashtirilmagan.</p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-primary" /> Barcha imtihonlar
          </CardTitle>
          <CardDescription>Guruhingiz uchun belgilangan imtihonlar tarixi va rejasi</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Imtihon nomi</TableHead>
                  <TableHead>Fan</TableHead>
                  <TableHead>Sana</TableHead>
                  <TableHead>Soat</TableHead>
                  <TableHead>Natija</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {!myExams.length ? (
                  <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">Imtihonlar mavjud emas.</TableCell></TableRow>
                ) : [...upcoming, ...past].map((exam: any) => (
                  <TableRow key={exam.id}>
                    <TableCell className="font-medium">{exam.title}</TableCell>
                    <TableCell className="text-muted-foreground">{exam.subjectName || "—"}</TableCell>
                    <TableCell>{format(new Date(exam.examDate), "dd.MM.yyyy")}</TableCell>
                    <TableCell className="text-muted-foreground text-sm">{exam.examTime || "—"}</TableCell>
                    <TableCell>
                      {exam.myScore != null ? (
                        <span className="font-bold font-serif text-primary">{exam.myScore}/{exam.maxScore}</span>
                      ) : (
                        <span className="text-muted-foreground text-sm">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
