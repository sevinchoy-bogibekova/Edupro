import { useGetTeacherDashboard } from "@workspace/api-client-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BookOpen, FileText, ClipboardList } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import { Link } from "wouter";

export default function TeacherDashboardPage() {
  const { data: dashboard, isLoading } = useGetTeacherDashboard();

  if (isLoading) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-serif font-bold tracking-tight">Bosh sahifa</h1>
        <div className="grid gap-4 md:grid-cols-3">
          {[1, 2, 3].map(i => <Skeleton key={i} className="h-32 rounded-xl" />)}
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          <Skeleton className="h-[300px] rounded-xl" />
          <Skeleton className="h-[300px] rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-serif font-bold tracking-tight">Xush kelibsiz</h1>
        <p className="text-muted-foreground mt-1">Darslaringizda nima bo'layotgani haqida ma'lumot.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Link href="/teacher/groups">
          <Card className="cursor-pointer hover:shadow-md hover:border-primary/40 transition-all">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Mening guruhlarim</CardTitle>
              <BookOpen className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold font-serif">{dashboard?.groups?.length || 0}</div>
              <p className="text-xs text-muted-foreground">Faol darslar</p>
            </CardContent>
          </Card>
        </Link>
        <Link href="/teacher/homework">
          <Card className="cursor-pointer hover:shadow-md hover:border-primary/40 transition-all">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Ko'rib chiqilishi kerak</CardTitle>
              <FileText className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold font-serif">{dashboard?.pendingSubmissions || 0}</div>
              <p className="text-xs text-muted-foreground">Baholanishi kerak</p>
            </CardContent>
          </Card>
        </Link>
        <Link href="/teacher/exams">
          <Card className="cursor-pointer hover:shadow-md hover:border-primary/40 transition-all">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Kelayotgan imtihonlar</CardTitle>
              <ClipboardList className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold font-serif">{dashboard?.upcomingExams?.length || 0}</div>
              <p className="text-xs text-muted-foreground">Rejalashtirilgan</p>
            </CardContent>
          </Card>
        </Link>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Mening guruhlarim</CardTitle>
            <CardDescription>Tayinlangan o'quv guruhlaringiz</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {dashboard?.groups?.map((group) => (
                <div key={group.id} className="flex items-center justify-between border-b pb-4 last:border-0 last:pb-0">
                  <div>
                    <h4 className="font-bold">{group.name}</h4>
                    <p className="text-sm text-muted-foreground">{group.subjectName}</p>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-medium bg-secondary/10 text-secondary-foreground px-2 py-1 rounded">
                      {group.studentCount} o'quvchi
                    </span>
                  </div>
                </div>
              ))}
              {!dashboard?.groups?.length && (
                <div className="text-sm text-muted-foreground text-center py-4">Hali guruh tayinlanmagan.</div>
              )}
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Kelayotgan imtihonlar</CardTitle>
              <CardDescription>Guruhlaringiz uchun rejalashtirilgan imtihonlar</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {dashboard?.upcomingExams?.map((exam) => (
                  <div key={exam.id} className="flex items-center gap-4 border-b pb-4 last:border-0 last:pb-0">
                    <div className="w-16 text-center bg-muted rounded p-2">
                      <div className="text-xs uppercase font-medium">{format(new Date(exam.examDate), 'MMM')}</div>
                      <div className="text-xl font-bold font-serif text-primary">{format(new Date(exam.examDate), 'd')}</div>
                    </div>
                    <div>
                      <h4 className="font-bold">{exam.title}</h4>
                      <p className="text-sm text-muted-foreground">{exam.groupName} • {exam.subjectName}</p>
                    </div>
                  </div>
                ))}
                {!dashboard?.upcomingExams?.length && (
                  <div className="text-sm text-muted-foreground text-center py-4">Kelayotgan imtihon yo'q.</div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>So'nggi shikoyatlar</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {dashboard?.recentComplaints?.map((complaint) => (
                  <div key={complaint.id} className="bg-destructive/5 border border-destructive/20 p-3 rounded-md">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm font-medium">Haqida: {complaint.studentName}</span>
                      <span className="text-xs text-muted-foreground">{format(new Date(complaint.createdAt), 'dd.MM.yyyy')}</span>
                    </div>
                    <p className="text-sm text-muted-foreground line-clamp-2">{complaint.text}</p>
                  </div>
                ))}
                {!dashboard?.recentComplaints?.length && (
                  <div className="text-sm text-muted-foreground text-center py-4">So'nggi shikoyat yo'q.</div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
