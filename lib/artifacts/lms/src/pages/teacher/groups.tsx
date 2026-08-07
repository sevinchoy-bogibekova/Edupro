import { useGetTeacherDashboard, useGetGroup } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Users, Clock, BookOpen, CalendarDays } from "lucide-react";

const DAY_LABELS: Record<string, string> = {
  "1": "Dushanba", "2": "Seshanba", "3": "Chorshanba",
  "4": "Payshanba", "5": "Juma", "6": "Shanba",
};

const SCHEDULE_TYPE_LABELS: Record<string, { label: string; className: string }> = {
  online:  { label: "Online",  className: "bg-blue-100 text-blue-700" },
  offline: { label: "Offline", className: "bg-green-100 text-green-700" },
  hybrid:  { label: "Aralash", className: "bg-purple-100 text-purple-700" },
};

function GroupDetailCard({ group }: { group: any }) {
  const { data: detail, isLoading } = useGetGroup(group.id);

  const scheduleDayLabels = group.scheduleDays
    ? group.scheduleDays.split(",").map((d: string) => DAY_LABELS[d.trim()] ?? d).join(", ")
    : null;
  const scheduleInfo = SCHEDULE_TYPE_LABELS[group.scheduleType ?? "offline"];

  return (
    <Card className="hover:shadow-md transition-shadow">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="text-lg">{group.name}</CardTitle>
            {group.subjectName && (
              <CardDescription className="mt-0.5 flex items-center gap-1">
                <BookOpen className="h-3.5 w-3.5" /> {group.subjectName}
              </CardDescription>
            )}
          </div>
          <Badge className={scheduleInfo.className}>{scheduleInfo.label}</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Jadval ma'lumotlari */}
        {(scheduleDayLabels || group.startTime) && (
          <div className="rounded-lg bg-muted/40 p-3 space-y-1 text-sm">
            {scheduleDayLabels && (
              <div className="flex items-center gap-2 text-muted-foreground">
                <CalendarDays className="h-4 w-4 shrink-0" />
                <span>{scheduleDayLabels}</span>
              </div>
            )}
            {group.startTime && group.endTime && (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Clock className="h-4 w-4 shrink-0" />
                <span>{group.startTime} — {group.endTime}</span>
              </div>
            )}
          </div>
        )}

        {/* O'quvchilar */}
        <div>
          <div className="flex items-center gap-2 mb-3">
            <Users className="h-4 w-4 text-primary" />
            <span className="text-sm font-semibold">
              O'quvchilar ({group.studentCount ?? detail?.students?.length ?? 0})
            </span>
          </div>
          {isLoading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => <Skeleton key={i} className="h-10" />)}
            </div>
          ) : detail?.students && detail.students.length > 0 ? (
            <div className="rounded-md border divide-y max-h-48 overflow-y-auto">
              {detail.students.map((student: any) => (
                <div key={student.id} className="flex items-center gap-3 px-3 py-2">
                  <Avatar className="h-7 w-7 shrink-0">
                    <AvatarImage src={student.photoUrl || undefined} />
                    <AvatarFallback className="text-xs bg-primary/10 text-primary">
                      {student.firstName?.[0]}{student.lastName?.[0]}
                    </AvatarFallback>
                  </Avatar>
                  <span className="text-sm font-medium">
                    {student.firstName} {student.lastName}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground italic text-center py-4">
              Guruhda o'quvchilar yo'q
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export default function TeacherGroupsPage() {
  const { data: dashboard, isLoading } = useGetTeacherDashboard();

  if (isLoading) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-serif font-bold tracking-tight">Mening guruhlarim</h1>
        <div className="grid gap-6 md:grid-cols-2">
          {[1, 2].map((i) => <Skeleton key={i} className="h-64" />)}
        </div>
      </div>
    );
  }

  const groups = dashboard?.groups ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-serif font-bold tracking-tight">Mening guruhlarim</h1>
        <p className="text-muted-foreground mt-1">
          Sizga tayinlangan barcha guruhlar va o'quvchilar ro'yxati.
        </p>
      </div>

      {groups.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 border border-dashed rounded-xl text-muted-foreground gap-3">
          <Users className="h-10 w-10" />
          <p className="text-sm">Hozircha sizga tayinlangan guruh yo'q.</p>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {groups.map((group) => (
            <GroupDetailCard key={group.id} group={group} />
          ))}
        </div>
      )}
    </div>
  );
}
