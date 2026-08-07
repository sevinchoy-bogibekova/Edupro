import { useGetStudentDashboard } from "@workspace/api-client-react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { CalendarDays, Clock, Wifi, MapPin, BookOpen } from "lucide-react";

const DAY_NAMES = ["Yakshanba", "Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba"];
const DAY_SHORT = ["Yak", "Du", "Se", "Ch", "Pa", "Ju", "Sh"];
// Show Mon–Sat (1–6)
const WEEK_DAYS = [1, 2, 3, 4, 5, 6];

const scheduleTypeConfig: Record<string, { label: string; color: string; icon: any }> = {
  online:  { label: "Onlayn",  color: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",  icon: Wifi },
  offline: { label: "Oflayn", color: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400", icon: MapPin },
  hybrid:  { label: "Aralash", color: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400", icon: BookOpen },
};

export default function StudentSchedulePage() {
  const { data: dashboard, isLoading: dashLoading } = useGetStudentDashboard();

  // student groupId is inside dashboard
  const groupId = (dashboard as any)?.group?.id ?? (dashboard as any)?.groupId ?? null;

  const { data: group, isLoading: groupLoading } = useQuery({
    queryKey: ["group", groupId],
    queryFn: () => fetch(`/api/groups/${groupId}`, { credentials: "include" }).then((r) => r.json()),
    enabled: !!groupId,
  });

  const isLoading = dashLoading || (!!groupId && groupLoading);

  // Parse scheduleDays: "1,3,5" → [1,3,5]
  const activeDays: number[] = group?.scheduleDays
    ? group.scheduleDays.split(",").map((d: string) => parseInt(d.trim(), 10)).filter((n: number) => !isNaN(n))
    : [];

  const typeConf = scheduleTypeConfig[group?.scheduleType ?? "offline"] ?? scheduleTypeConfig.offline;

  if (isLoading) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-serif font-bold tracking-tight">Haftalik jadval</h1>
        <div className="grid grid-cols-3 md:grid-cols-6 gap-3">
          {WEEK_DAYS.map((d) => <Skeleton key={d} className="h-36 rounded-xl" />)}
        </div>
      </div>
    );
  }

  if (!groupId || !group || group.error) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-serif font-bold tracking-tight">Haftalik jadval</h1>
        <Card className="border-dashed">
          <CardContent className="p-12 text-center">
            <CalendarDays className="h-12 w-12 text-muted-foreground mx-auto mb-4 opacity-40" />
            <h3 className="text-lg font-medium mb-1">Jadval topilmadi</h3>
            <p className="text-muted-foreground text-sm">Guruhingiz mavjud emas yoki jadval sozlanmagan. Admin bilan bog'laning.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const hasSchedule = activeDays.length > 0 || group.startTime;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-serif font-bold tracking-tight">Haftalik jadval</h1>
        <p className="text-muted-foreground mt-1">{group.name} guruhining dars jadvali.</p>
      </div>

      {/* Group info card */}
      <Card>
        <CardContent className="p-5 flex flex-wrap gap-4 items-center">
          <div className="flex items-center gap-2 text-sm">
            <BookOpen className="h-4 w-4 text-primary" />
            <span className="font-medium">{group.subjectName || "Fan belgilanmagan"}</span>
          </div>
          {group.teacherName && (
            <div className="flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">O'qituvchi:</span>
              <span className="font-medium">{group.teacherName}</span>
            </div>
          )}
          {group.startTime && group.endTime && (
            <div className="flex items-center gap-2 text-sm">
              <Clock className="h-4 w-4 text-primary" />
              <span className="font-medium">{group.startTime} – {group.endTime}</span>
            </div>
          )}
          <div className={`flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full ${typeConf.color}`}>
            <typeConf.icon className="h-3.5 w-3.5" />
            {typeConf.label}
          </div>
        </CardContent>
      </Card>

      {!hasSchedule ? (
        <Card className="border-dashed">
          <CardContent className="p-8 text-center">
            <CalendarDays className="h-10 w-10 text-muted-foreground mx-auto mb-3 opacity-40" />
            <p className="text-muted-foreground">Dars kunlari va vaqti hali belgilanmagan. Admin sozlaydi.</p>
          </CardContent>
        </Card>
      ) : (
        /* Weekly grid */
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
          {WEEK_DAYS.map((dayNum) => {
            const isActive = activeDays.includes(dayNum);
            return (
              <Card
                key={dayNum}
                className={`transition-all ${isActive ? "border-primary/40 shadow-sm" : "opacity-50 border-dashed"}`}
              >
                <CardHeader className="pb-2 pt-4 px-4">
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-bold uppercase tracking-wider ${isActive ? "text-primary" : "text-muted-foreground"}`}>
                      {DAY_SHORT[dayNum]}
                    </span>
                    {isActive && (
                      <span className="h-2 w-2 rounded-full bg-primary" />
                    )}
                  </div>
                  <p className="text-sm font-medium">{DAY_NAMES[dayNum]}</p>
                </CardHeader>
                <CardContent className="px-4 pb-4">
                  {isActive ? (
                    <div className="space-y-2">
                      {group.startTime && group.endTime && (
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Clock className="h-3 w-3 shrink-0" />
                          <span>{group.startTime}–{group.endTime}</span>
                        </div>
                      )}
                      <div className={`text-xs font-medium px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${typeConf.color}`}>
                        <typeConf.icon className="h-3 w-3" />
                        {typeConf.label}
                      </div>
                      {group.subjectName && (
                        <p className="text-xs text-muted-foreground mt-1">{group.subjectName}</p>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">Dam olish</p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Legend */}
      <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-primary" /> Dars kuni
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-muted-foreground/30" /> Dam olish
        </div>
      </div>
    </div>
  );
}
