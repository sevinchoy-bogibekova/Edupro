import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Users, UserRound, Layers3, CreditCard, CheckCircle2, Clock3 } from "lucide-react";
import { Link } from "wouter";

type ReceptionistDashboard = {
  totalStudents: number;
  activeGroups: number;
  inactiveGroups: number;
  groups: Array<{
    id: number;
    name: string;
    subjectName: string | null;
    active: boolean;
    studentCount: number;
    paidCount: number;
  }>;
  subjects: Array<{ name: string; studentCount: number }>;
};

export default function ReceptionistDashboardPage() {
  const { data, isLoading } = useQuery<ReceptionistDashboard>({
    queryKey: ["receptionist-dashboard"],
    queryFn: () => fetch("/api/dashboard/receptionist", { credentials: "include" }).then((r) => r.json()),
  });

  const stats = [
    { label: "Jami o'quvchilar", value: data?.totalStudents ?? 0, icon: Users, color: "text-blue-600", bg: "bg-blue-100", href: "/receptionist/students" },
    { label: "Faol guruhlar", value: data?.activeGroups ?? 0, icon: CheckCircle2, color: "text-emerald-600", bg: "bg-emerald-100", href: "/receptionist/groups" },
    { label: "Nofaol guruhlar", value: data?.inactiveGroups ?? 0, icon: Clock3, color: "text-amber-600", bg: "bg-amber-100", href: "/receptionist/groups" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-serif font-bold tracking-tight">Qabulxona dashboardi</h1>
        <p className="mt-1 text-muted-foreground">O'quvchilar, guruhlar va to'lovlar bo'yicha tezkor ma'lumot.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {stats.map(({ label, value, icon: Icon, color, bg, href }) => (
          <Link key={label} href={href}>
            <Card className="cursor-pointer hover:shadow-md hover:border-primary/40 transition-all">
              <CardContent className="flex items-center gap-4 pt-6">
                <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${bg}`}>
                  <Icon className={`h-5 w-5 ${color}`} />
                </div>
                <div>
                  <div className="text-2xl font-bold">{isLoading ? "—" : value}</div>
                  <div className="text-sm text-muted-foreground">{label}</div>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.35fr]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><BookIcon /> Fanlar bo'yicha o'quvchilar</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {data?.subjects.length ? data.subjects.map((subject) => (
              <div key={subject.name} className="flex items-center justify-between rounded-lg border p-3">
                <span className="font-medium">{subject.name || "Fan belgilanmagan"}</span>
                <Badge variant="secondary">{subject.studentCount} ta</Badge>
              </div>
            )) : <p className="text-sm text-muted-foreground">Hozircha ma'lumot yo'q.</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Layers3 className="h-5 w-5 text-primary" /> Guruhlar va to'lovlar</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted/30 text-left">
                  <tr><th className="p-3">Guruh</th><th className="p-3">O'quvchi</th><th className="p-3">To'lov qilgan</th><th className="p-3">Holat</th></tr>
                </thead>
                <tbody>
                  {data?.groups.map((group) => (
                    <tr key={group.id} className="border-b last:border-0">
                      <td className="p-3"><div className="font-medium">{group.name}</div><div className="text-xs text-muted-foreground">{group.subjectName || "Fan belgilanmagan"}</div></td>
                      <td className="p-3">{group.studentCount} ta</td>
                      <td className="p-3">{group.paidCount} ta</td>
                      <td className="p-3"><Badge variant={group.active ? "default" : "outline"}>{group.active ? "Faol" : "Nofaol"}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!data?.groups.length && <p className="p-6 text-center text-sm text-muted-foreground">Guruhlar topilmadi.</p>}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function BookIcon() {
  return <UserRound className="h-5 w-5 text-primary" />;
}