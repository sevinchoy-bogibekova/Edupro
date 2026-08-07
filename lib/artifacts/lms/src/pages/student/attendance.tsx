import { useListAttendance } from "@workspace/api-client-react";
import { useAuth } from "@/components/auth-provider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Calendar, CheckCircle2, XCircle, Clock, FileText } from "lucide-react";
import { format } from "date-fns";

const statusConfig: Record<string, { label: string; className: string; icon: React.ElementType }> = {
  present: { label: "Keldi", className: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400", icon: CheckCircle2 },
  absent: { label: "Kelmadi", className: "bg-destructive/10 text-destructive", icon: XCircle },
  late: { label: "Kechikdi", className: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-500", icon: Clock },
  excused: { label: "Sababli", className: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-400", icon: FileText },
};

export default function StudentAttendancePage() {
  const { user } = useAuth();
  const { data: attendance, isLoading } = useListAttendance(
    { studentId: user?.profileId ?? undefined },
  );

  const sorted = [...(attendance ?? [])].sort((a, b) => (a.date > b.date ? -1 : 1));

  const total = sorted.length;
  const present = sorted.filter((a) => a.status === "present").length;
  const absent = sorted.filter((a) => a.status === "absent").length;
  const late = sorted.filter((a) => a.status === "late").length;
  const excused = sorted.filter((a) => a.status === "excused").length;
  const rate = total ? Math.round(((present + late) / total) * 100) : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-serif font-bold tracking-tight">Davomat</h1>
        <p className="text-muted-foreground mt-1">Sizning dars davomatingiz tarixi.</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Jami kunlar", value: total, className: "" },
          { label: "Keldi", value: present, className: "text-green-600" },
          { label: "Kelmadi", value: absent, className: "text-destructive" },
          { label: "Davomat %", value: `${rate}%`, className: rate >= 80 ? "text-green-600" : rate >= 60 ? "text-yellow-600" : "text-destructive" },
        ].map((stat) => (
          <Card key={stat.label}>
            <CardContent className="pt-5 pb-4 text-center">
              <div className={`text-3xl font-bold font-serif ${stat.className}`}>{stat.value}</div>
              <p className="text-xs text-muted-foreground mt-1 uppercase tracking-wide">{stat.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="h-5 w-5 text-primary" /> Davomat tarixi
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Sana</TableHead>
                  <TableHead>Holat</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={2} className="text-center py-8">Yuklanmoqda...</TableCell>
                  </TableRow>
                ) : sorted.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={2} className="text-center py-8 text-muted-foreground">
                      Hozircha davomat ma'lumotlari yo'q.
                    </TableCell>
                  </TableRow>
                ) : sorted.map((a) => {
                  const cfg = statusConfig[a.status] ?? statusConfig.present;
                  const Icon = cfg.icon;
                  return (
                    <TableRow key={a.id}>
                      <TableCell className="font-medium">
                        {format(new Date(a.date + "T00:00:00"), "dd.MM.yyyy")}
                      </TableCell>
                      <TableCell>
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${cfg.className}`}>
                          <Icon className="h-3.5 w-3.5" />
                          {cfg.label}
                        </span>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
