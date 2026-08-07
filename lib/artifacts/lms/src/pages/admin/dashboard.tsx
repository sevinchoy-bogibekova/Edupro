import { useGetAdminDashboard } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, UserSquare, UsersRound, BookOpen, Activity, Percent, Banknote } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Link } from "wouter";

const actionLabels: Record<string, string> = {
  login: "Tizimga kirdi",
  logout: "Tizimdan chiqdi",
  create_teacher: "O'qituvchi yaratdi",
  create_student: "O'quvchi yaratdi",
  create_parent: "Ota-ona yaratdi",
  create_group: "Guruh yaratdi",
  update_profile: "Profilni yangiladi",
  change_password: "Parolni o'zgartirdi",
  mark_attendance: "Davomatni belgiladi",
  update_attendance: "Davomatni yangiladi",
};

export default function AdminDashboardPage() {
  const { data: dashboard, isLoading } = useGetAdminDashboard();

  if (isLoading) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-serif font-bold tracking-tight">Bosh sahifa</h1>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-32 rounded-xl" />)}
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          <Skeleton className="h-[400px] rounded-xl" />
          <Skeleton className="h-[400px] rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-serif font-bold tracking-tight">Bosh sahifa</h1>
        <p className="text-muted-foreground mt-1">Markaz uchun asosiy ko'rsatkichlar va so'nggi faoliyat.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Link href="/admin/students">
          <Card className="cursor-pointer hover:shadow-md hover:border-primary/40 transition-all">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Jami o'quvchilar</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold font-serif">{dashboard?.totalStudents || 0}</div>
            </CardContent>
          </Card>
        </Link>
        <Link href="/admin/teachers">
          <Card className="cursor-pointer hover:shadow-md hover:border-primary/40 transition-all">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Jami o'qituvchilar</CardTitle>
              <UserSquare className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold font-serif">{dashboard?.totalTeachers || 0}</div>
            </CardContent>
          </Card>
        </Link>
        <Link href="/admin/parents">
          <Card className="cursor-pointer hover:shadow-md hover:border-primary/40 transition-all">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Jami ota-onalar</CardTitle>
              <UsersRound className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold font-serif">{dashboard?.totalParents || 0}</div>
            </CardContent>
          </Card>
        </Link>
        <Link href="/admin/groups">
          <Card className="cursor-pointer hover:shadow-md hover:border-primary/40 transition-all">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Faol guruhlar</CardTitle>
              <BookOpen className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold font-serif">{dashboard?.totalGroups || 0}</div>
            </CardContent>
          </Card>
        </Link>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card className="col-span-1 border-primary/20">
          <CardHeader className="bg-primary/5 border-b pb-4">
            <CardTitle className="flex items-center gap-2">
              <Percent className="h-4 w-4 text-primary" /> Bugungi davomat
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-6">
            <div className="text-center">
              <div className="text-5xl font-bold font-serif text-primary">
                {dashboard?.todayAttendanceRate || 0}%
              </div>
              <p className="text-sm text-muted-foreground mt-2">Bugun barcha guruhlardagi davomatlik darajasi</p>
            </div>
          </CardContent>
        </Card>

        <Link href="/admin/payments">
          <Card className="col-span-1 border-secondary/20 cursor-pointer hover:shadow-md hover:border-primary/40 transition-all">
            <CardHeader className="bg-secondary/5 border-b pb-4">
              <CardTitle className="flex items-center gap-2">
                <Banknote className="h-4 w-4 text-secondary" /> To'lov holati
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">To'langan</span>
                  <span className="text-sm font-bold text-green-600">{dashboard?.paymentStats?.paid || 0}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">Qisman</span>
                  <span className="text-sm font-bold text-yellow-600">{dashboard?.paymentStats?.partial || 0}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">To'lanmagan</span>
                  <span className="text-sm font-bold text-destructive">{dashboard?.paymentStats?.unpaid || 0}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </Link>

        <Card className="col-span-1 md:col-span-2 lg:col-span-1">
          <CardHeader className="pb-4">
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-muted-foreground" /> So'nggi faoliyat
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <ScrollArea className="h-[200px]">
              <div className="divide-y">
                {dashboard?.recentActivity?.map((log) => (
                  <div key={log.id} className="p-4 flex items-start gap-4">
                    <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center shrink-0 mt-0.5">
                      <Activity className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div>
                      <p className="text-sm font-medium">
                        {actionLabels[log.action] || log.action.replace(/_/g, ' ')}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {log.userName || 'Tizim'} • {format(new Date(log.createdAt), 'dd.MM.yyyy HH:mm')}
                      </p>
                    </div>
                  </div>
                ))}
                {!dashboard?.recentActivity?.length && (
                  <div className="p-4 text-center text-sm text-muted-foreground">So'nggi faoliyat yo'q.</div>
                )}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
