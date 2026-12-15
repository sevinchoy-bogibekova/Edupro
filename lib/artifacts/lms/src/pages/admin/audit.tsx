import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  History, Search, RefreshCw, Pencil, Trash2, Plus, ShieldCheck,
  LogIn, LogOut, ShieldAlert, ListChecks,
} from "lucide-react";
import { format } from "date-fns";

type AuditLog = {
  id: number;
  userId: number | null;
  userName: string | null;
  role: string | null;
  action: string;
  details: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
};

type AuditStats = {
  total: number;
  creates: number;
  updates: number;
  deletes: number;
  logins: number;
  failedLogins: number;
  logouts: number;
  actions: number;
};

const ACTION_LABELS: Record<string, string> = {
  // Tizimga kirish
  login: "Tizimga kirish",
  logout: "Tizimdan chiqish",
  failed_login: "Muvaffaqiyatsiz kirish",
  // O'quvchilar
  create_student: "O'quvchi qo'shildi",
  update_student: "O'quvchi tahrirlandi",
  delete_student: "O'quvchi o'chirildi",
  import_students: "O'quvchilar import qilindi",
  // O'qituvchilar
  create_teacher: "O'qituvchi qo'shildi",
  update_teacher: "O'qituvchi tahrirlandi",
  delete_teacher: "O'qituvchi o'chirildi",
  // Ota-onalar
  create_parent: "Ota-ona qo'shildi",
  update_parent: "Ota-ona tahrirlandi",
  delete_parent: "Ota-ona o'chirildi",
  // Guruhlar
  create_group: "Guruh qo'shildi",
  update_group: "Guruh tahrirlandi",
  delete_group: "Guruh o'chirildi",
  activate_group: "Guruh faollashtirildi",
  // Fanlar
  create_subject: "Fan qo'shildi",
  update_subject: "Fan tahrirlandi",
  delete_subject: "Fan o'chirildi",
  // To'lovlar
  create_payment: "To'lov qo'shildi",
  update_payment: "To'lov tahrirlandi",
  delete_payment: "To'lov o'chirildi",
  // Imtihonlar
  create_exam: "Imtihon qo'shildi",
  update_exam: "Imtihon tahrirlandi",
  delete_exam: "Imtihon o'chirildi",
  submit_exam_results: "Imtihon natijalari kiritildi",
  // Testlar
  create_test: "Test qo'shildi",
  update_test: "Test tahrirlandi",
  delete_test: "Test o'chirildi",
  import_test_questions: "Test savollari import qilindi",
  submit_test: "Test topshirildi",
  // Uyga vazifa
  create_homework: "Uyga vazifa qo'shildi",
  update_homework: "Uyga vazifa tahrirlandi",
  delete_homework: "Uyga vazifa o'chirildi",
  submit_homework: "Uyga vazifa topshirildi",
  grade_submission: "Vazifa baholandi",
  // Davomat
  mark_attendance: "Davomat belgilandi",
  update_attendance: "Davomat tahrirlandi",
  delete_attendance: "Davomat o'chirildi",
  // Baholar
  create_grade: "Baho qo'yildi",
  update_grade: "Baho tahrirlandi",
  delete_grade: "Baho o'chirildi",
  // Majlislar
  create_meeting: "Majlis qo'shildi",
  update_meeting: "Majlis tahrirlandi",
  delete_meeting: "Majlis o'chirildi",
  // Shikoyatlar
  create_complaint: "Shikoyat qo'shildi",
  update_complaint: "Shikoyat tahrirlandi",
  delete_complaint: "Shikoyat o'chirildi",
  // Yangiliklar / tadbirlar
  create_news: "Yangilik qo'shildi",
  update_news: "Yangilik tahrirlandi",
  delete_news: "Yangilik o'chirildi",
  create_event: "Tadbir qo'shildi",
  update_event: "Tadbir tahrirlandi",
  delete_event: "Tadbir o'chirildi",
  // Shartnomalar
  create_contract: "Shartnoma qo'shildi",
  update_contract: "Shartnoma tahrirlandi",
  delete_contract: "Shartnoma o'chirildi",
  // Kurslar
  create_course: "Kurs qo'shildi",
  update_course: "Kurs tahrirlandi",
  delete_course: "Kurs o'chirildi",
  create_module: "Modul qo'shildi",
  update_module: "Modul tahrirlandi",
  delete_module: "Modul o'chirildi",
  create_lesson: "Dars qo'shildi",
  update_lesson: "Dars tahrirlandi",
  delete_lesson: "Dars o'chirildi",
  complete_lesson: "Dars yakunlandi",
  submit_lesson_quiz: "Dars testi topshirildi",
  // Foydalanuvchilar
  create_user: "Foydalanuvchi qo'shildi",
  reset_password: "Parol yangilandi",
  update_username: "Login o'zgartirildi",
  update_profile: "Profil tahrirlandi",
  change_password: "Parol o'zgartirildi",
  // Boshqa
  send_notification: "Bildirishnoma yuborildi",
  update_parent_finance: "Ota-ona moliyasi yangilandi",
};

const roleLabels: Record<string, string> = {
  owner: "Sayt egasi",
  admin: "Administrator",
  teacher: "O'qituvchi",
  student: "O'quvchi",
  parent: "Ota-ona",
  receptionist: "Qabulxona",
};

const VERB_LABELS: Record<string, string> = {
  create: "qo'shildi",
  update: "tahrirlandi",
  delete: "o'chirildi",
  import: "import qilindi",
  activate: "faollashtirildi",
  mark: "belgilandi",
  send: "yuborildi",
  grade: "baholandi",
  submit: "topshirildi",
  reset: "yangilandi",
  complete: "yakunlandi",
};

const ENTITY_LABELS: Record<string, string> = {
  student: "O'quvchi",
  teacher: "O'qituvchi",
  parent: "Ota-ona",
  group: "Guruh",
  subject: "Fan",
  payment: "To'lov",
  exam: "Imtihon",
  test: "Test",
  homework: "Uyga vazifa",
  meeting: "Majlis",
  complaint: "Shikoyat",
  course: "Kurs",
  module: "Modul",
  lesson: "Dars",
  user: "Foydalanuvchi",
  news: "Yangilik",
  event: "Tadbir",
  contract: "Shartnoma",
  grade: "Baho",
  attendance: "Davomat",
  notification: "Bildirishnoma",
  profile: "Profil",
  password: "Parol",
  username: "Login",
  quiz: "Test",
  students: "O'quvchilar",
  questions: "Savollar",
  results: "Natijalar",
};

/** Noma'lum amal nomini ham o'qiladigan ko'rinishga keltiradi. */
function actionLabel(action: string): string {
  if (ACTION_LABELS[action]) return ACTION_LABELS[action];
  const [verb, ...rest] = action.split("_");
  const entity = rest.join("_");
  const verbLabel = VERB_LABELS[verb];
  const entityLabel = ENTITY_LABELS[entity];
  if (verbLabel && entityLabel) return `${entityLabel} ${verbLabel}`;
  return action.replace(/_/g, " ");
}

function actionIcon(action: string) {
  if (action === "failed_login") return ShieldAlert;
  if (action === "login") return LogIn;
  if (action === "logout") return LogOut;
  if (action.startsWith("delete")) return Trash2;
  if (action.startsWith("create") || action.startsWith("import") || action.startsWith("mark") || action.startsWith("send")) return Plus;
  if (action.startsWith("update") || action.startsWith("activate") || action.startsWith("grade")) return Pencil;
  return ShieldCheck;
}

function actionTone(action: string) {
  if (action === "failed_login") return "text-red-600";
  if (action.startsWith("delete")) return "text-red-600";
  if (action.startsWith("update") || action.startsWith("activate") || action.startsWith("grade")) return "text-amber-600";
  if (action.startsWith("create") || action.startsWith("import") || action.startsWith("mark") || action.startsWith("send")) return "text-emerald-600";
  return "text-primary";
}

function shortDevice(userAgent: string | null) {
  if (!userAgent) return "—";
  if (/android/i.test(userAgent)) return "Android";
  if (/iphone|ipad|ios/i.test(userAgent)) return "iOS";
  if (/windows/i.test(userAgent)) return "Windows";
  if (/mac os/i.test(userAgent)) return "macOS";
  if (/linux/i.test(userAgent)) return "Linux";
  return userAgent.slice(0, 24);
}

function buildParams(values: Record<string, string | undefined>) {
  const params = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    if (value) params.set(key, value);
  });
  return params.toString();
}

export default function AdminAuditPage() {
  const [tab, setTab] = useState<"actions" | "logins">("actions");
  const [category, setCategory] = useState<"all" | "create" | "update" | "delete">("all");
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("all");
  const [action, setAction] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const baseFilters = {
    search: search.trim() || undefined,
    role: role !== "all" ? role : undefined,
    action: action !== "all" ? action : undefined,
    from: from || undefined,
    to: to || undefined,
  };

  const logsQuery = useQuery<AuditLog[]>({
    queryKey: ["audit-logs", tab, category, baseFilters],
    queryFn: async () => {
      const categoryParam = tab === "logins"
        ? "login"
        : category === "all" ? "actions" : category;
      const query = buildParams({ ...baseFilters, category: categoryParam });
      const res = await fetch(`/api/audit-logs?${query}`, { credentials: "include" });
      if (!res.ok) throw new Error("Amallar tarixini yuklab bo'lmadi");
      return res.json();
    },
  });

  const statsQuery = useQuery<AuditStats>({
    queryKey: ["audit-stats", baseFilters],
    queryFn: async () => {
      const query = buildParams(baseFilters);
      const res = await fetch(`/api/audit-logs/stats?${query}`, { credentials: "include" });
      if (!res.ok) throw new Error("Statistika yuklanmadi");
      return res.json();
    },
  });

  const logs = logsQuery.data ?? [];
  const stats = statsQuery.data;

  const { data: allLogs = [] } = useQuery<AuditLog[]>({
    queryKey: ["audit-actions-list"],
    queryFn: async () => {
      const res = await fetch("/api/audit-logs?limit=500", { credentials: "include" });
      return res.ok ? res.json() : [];
    },
  });

  const actionOptions = useMemo(() => {
    const set = new Set<string>(Object.keys(ACTION_LABELS));
    allLogs.forEach((l) => set.add(l.action));
    const list = Array.from(set).sort();
    const onlyLogins = tab === "logins";
    return list.filter((a) =>
      onlyLogins
        ? ["login", "logout", "failed_login"].includes(a)
        : !["login", "logout", "failed_login"].includes(a),
    );
  }, [allLogs, tab]);

  const categoryCards = [
    {
      key: "all" as const,
      label: "Jami amallar",
      value: stats?.actions ?? 0,
      cls: "text-primary",
      icon: ListChecks,
    },
    { key: "create" as const, label: "Qo'shish", value: stats?.creates ?? 0, cls: "text-emerald-600", icon: Plus },
    { key: "update" as const, label: "Tahrirlash", value: stats?.updates ?? 0, cls: "text-amber-600", icon: Pencil },
    { key: "delete" as const, label: "O'chirish", value: stats?.deletes ?? 0, cls: "text-red-600", icon: Trash2 },
  ];

  const isFetching = logsQuery.isFetching || statsQuery.isFetching;

  const refresh = () => {
    logsQuery.refetch();
    statsQuery.refetch();
  };

  const resetFilters = () => {
    setSearch("");
    setRole("all");
    setAction("all");
    setFrom("");
    setTo("");
    setCategory("all");
  };

  const hasFilters = Boolean(
    search || role !== "all" || action !== "all" || from || to
      || (tab === "actions" && category !== "all"),
  );

  const renderTable = (mode: "actions" | "logins") => (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Vaqt</TableHead>
            <TableHead>Foydalanuvchi</TableHead>
            <TableHead>Rol</TableHead>
            <TableHead>{mode === "logins" ? "Holat" : "Amal"}</TableHead>
            {mode === "logins" ? <TableHead>Qurilma</TableHead> : <TableHead>Tafsilot</TableHead>}
            <TableHead>IP</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {logsQuery.isLoading ? (
            <TableRow>
              <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">Yuklanmoqda...</TableCell>
            </TableRow>
          ) : logs.length === 0 ? (
            <TableRow>
              <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                {hasFilters ? "Bu filtr bo'yicha yozuv topilmadi." : "Hozircha yozuv yo'q."}
              </TableCell>
            </TableRow>
          ) : (
            logs.map((log) => {
              const Icon = actionIcon(log.action);
              return (
                <TableRow key={log.id}>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    {format(new Date(log.createdAt), "dd.MM.yyyy HH:mm")}
                  </TableCell>
                  <TableCell className="font-medium">{log.userName || "—"}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{roleLabels[log.role || ""] || log.role || "—"}</Badge>
                  </TableCell>
                  <TableCell>
                    <span className={`inline-flex items-center gap-1.5 text-sm ${actionTone(log.action)}`}>
                      <Icon className="h-3.5 w-3.5" />
                      {actionLabel(log.action)}
                    </span>
                  </TableCell>
                  {mode === "logins" ? (
                    <TableCell className="text-sm text-muted-foreground">
                      {shortDevice(log.userAgent)}
                    </TableCell>
                  ) : (
                    <TableCell className="text-sm max-w-[420px]">{log.details || "—"}</TableCell>
                  )}
                  <TableCell className="text-xs text-muted-foreground">{log.ipAddress || "—"}</TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-3xl font-serif font-bold tracking-tight">Amallar tarixi</h1>
          <p className="text-muted-foreground mt-1">
            Barcha foydalanuvchilarning qo'shish, tahrirlash va o'chirish amallari hamda tizimga kirishlari.
          </p>
        </div>
        <Button variant="outline" className="gap-2" onClick={refresh} disabled={isFetching}>
          <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
          Yangilash
        </Button>
      </div>

      <Tabs value={tab} onValueChange={(v) => { setTab(v as "actions" | "logins"); setAction("all"); }}>
        <TabsList>
          <TabsTrigger value="actions" className="gap-2">
            <History className="h-4 w-4" /> Amallar
          </TabsTrigger>
          <TabsTrigger value="logins" className="gap-2">
            <LogIn className="h-4 w-4" /> Kirishlar tarixi
          </TabsTrigger>
        </TabsList>

        <TabsContent value="actions" className="space-y-4 mt-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {categoryCards.map((card) => {
              const active = category === card.key;
              return (
                <button
                  key={card.key}
                  type="button"
                  onClick={() => setCategory(active && card.key !== "all" ? "all" : card.key)}
                  className={`text-left rounded-xl border bg-card transition-all ${
                    active
                      ? "border-primary ring-2 ring-primary/40 shadow-sm"
                      : "hover:border-primary/40 hover:shadow-sm"
                  }`}
                >
                  <div className="p-4">
                    <div className="flex items-center justify-between">
                      <div className={`text-2xl font-bold ${card.cls}`}>{card.value}</div>
                      <card.icon className={`h-5 w-5 ${card.cls} opacity-60`} />
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">{card.label}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </TabsContent>

        <TabsContent value="logins" className="mt-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Card>
              <CardContent className="pt-4 pb-4 flex items-center justify-between">
                <div>
                  <div className="text-2xl font-bold text-emerald-600">{stats?.logins ?? 0}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">Muvaffaqiyatli kirishlar</div>
                </div>
                <LogIn className="h-5 w-5 text-emerald-600 opacity-60" />
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4 pb-4 flex items-center justify-between">
                <div>
                  <div className="text-2xl font-bold text-red-600">{stats?.failedLogins ?? 0}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">Muvaffaqiyatsiz urinishlar</div>
                </div>
                <ShieldAlert className="h-5 w-5 text-red-600 opacity-60" />
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4 pb-4 flex items-center justify-between">
                <div>
                  <div className="text-2xl font-bold text-primary">{logs.length}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">Ko'rsatilgan yozuvlar</div>
                </div>
                <ListChecks className="h-5 w-5 text-primary opacity-60" />
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <Card className="mt-4">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <History className="h-5 w-5 text-primary" /> Filtrlar
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="relative sm:col-span-2 lg:col-span-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Foydalanuvchi, tafsilot yoki amal bo'yicha..."
                  className="pl-9"
                />
              </div>
              <Select value={role} onValueChange={setRole}>
                <SelectTrigger><SelectValue placeholder="Rol" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Barcha rollar</SelectItem>
                  {Object.entries(roleLabels).map(([value, label]) => (
                    <SelectItem key={value} value={value}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={action} onValueChange={setAction}>
                <SelectTrigger><SelectValue placeholder="Amal turi" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Barcha amallar</SelectItem>
                  {actionOptions.map((a) => (
                    <SelectItem key={a} value={a}>{actionLabel(a)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} title="Boshlanish sanasi" />
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} title="Tugash sanasi" />
              <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">
                  Jami {stats?.total ?? 0} yozuv · ko'rsatilgan {logs.length}
                </span>
                {hasFilters && (
                  <Button variant="ghost" size="sm" onClick={resetFilters}>Filtrlarni tozalash</Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {tab === "logins" ? (
                <><LogIn className="h-5 w-5 text-primary" /> Kirishlar tarixi</>
              ) : (
                <><History className="h-5 w-5 text-primary" /> Amallar ro'yxati</>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>{renderTable(tab)}</CardContent>
        </Card>
      </Tabs>
    </div>
  );
}
