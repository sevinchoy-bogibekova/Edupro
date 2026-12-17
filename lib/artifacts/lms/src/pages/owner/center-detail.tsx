import { useState } from "react";
import { Link, useParams } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig,
} from "@/components/ui/chart";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  ArrowLeft, Banknote, BookOpen, Building2, CreditCard, GraduationCap,
  KeyRound, Landmark, MessageSquare, MessagesSquare, RefreshCw, Search,
  ShieldAlert, Trash2, TrendingUp, UserSquare, Users,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { formatMonth } from "@/lib/payment-utils";
import { format } from "date-fns";

function formatUZS(amount: number): string {
  return (amount || 0).toLocaleString("uz-UZ").replace(/,/g, " ") + " so'm";
}

function formatShort(amount: number): string {
  const value = amount || 0;
  if (value >= 1_000_000_000) return (value / 1_000_000_000).toFixed(1) + " mlrd";
  if (value >= 1_000_000) return (value / 1_000_000).toFixed(1) + " mln";
  if (value >= 1_000) return (value / 1_000).toFixed(0) + " ming";
  return String(value);
}

type RoleCounts = Record<string, number>;

type CenterDetail = {
  id: number;
  name: string;
  address: string | null;
  phone: string | null;
  directorName: string | null;
  monthlyFee: number;
  subscriptionFee: number;
  notes: string | null;
  isActive: boolean;
  studentCount: number;
  groupCount: number;
  teacherCount: number;
  subjectCount: number;
  accountCount: number;
  avgGrade: number;
  attendanceRate: number;
  revenue: number;
  monthRevenue: number;
  expected: number;
  debt: number;
  paymentCount: number;
  lastPaymentDate: string | null;
  students: {
    id: number; firstName: string; lastName: string;
    username: string; groupName: string | null;
  }[];
  groups: {
    id: number; name: string; active: boolean;
    startDate: string | null; startTime: string | null;
    subjectName: string | null; teacherName: string | null;
    studentCount: number;
  }[];
  teachers: {
    id: number; firstName: string; lastName: string; username: string;
    subjectName: string | null; groupCount: number; studentCount: number;
  }[];
  subjects: {
    id: number; name: string; groupCount: number;
    studentCount: number; avgGrade: number;
  }[];
  paymentTrend: { month: string; revenue: number; expected: number }[];
  recentPayments: {
    id: number; studentName: string; groupName: string | null;
    amount: number; paidAmount: number; status: string;
    month: string; paidDate: string | null;
  }[];
  accountRoles: RoleCounts;
  admin: {
    id: number; username: string; firstName: string | null;
    lastName: string | null; lastLogin: string | null;
  } | null;
};

type TabKey =
  | "umumiy" | "oquvchilar" | "oqituvchilar" | "guruhlar"
  | "fanlar" | "tolovlar" | "natijalar" | "chatlar";

const TABS: { key: TabKey; label: string }[] = [
  { key: "umumiy", label: "Umumiy" },
  { key: "oquvchilar", label: "O'quvchilar" },
  { key: "oqituvchilar", label: "O'qituvchilar" },
  { key: "guruhlar", label: "Guruhlar" },
  { key: "fanlar", label: "Fanlar" },
  { key: "tolovlar", label: "To'lovlar" },
  { key: "natijalar", label: "Natijalar" },
  { key: "chatlar", label: "Chatlar" },
];

type GroupChatSummary = {
  id: number;
  name: string;
  groupId: number;
  groupName: string | null;
  memberCount: number;
  lastMessage: string | null;
  lastMessageAt: string | null;
};

type ChatMessage = {
  id: number;
  senderName: string;
  senderRole: string;
  content: string | null;
  mediaUrl?: string | null;
  mediaType?: string | null;
  createdAt: string | null;
};

type GroupChatDetail = {
  id: number;
  name: string;
  messages: ChatMessage[];
};

type ThreadUser = { id: number; name: string; role: string };

type Conversation = {
  userA: ThreadUser;
  userB: ThreadUser;
  lastMessage: string | null;
  lastAt: string | null;
  messageCount: number;
};

type PrivateMessage = {
  id: number;
  fromUserId: number;
  toUserId: number;
  content: string;
  createdAt: string | null;
  senderName: string;
};

type PrivateThread = {
  userA: ThreadUser;
  userB: ThreadUser;
  messages: PrivateMessage[];
};

async function deleteRequest(url: string): Promise<void> {
  const res = await fetch(url, {
    method: "DELETE",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
  });
  if (!res.ok && res.status !== 204) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { error?: string })?.error || "O'chirib bo'lmadi");
  }
}

const trendConfig = {
  revenue: { label: "Tushum", color: "hsl(var(--primary))" },
  expected: { label: "Kutilgan", color: "hsl(var(--muted-foreground))" },
} satisfies ChartConfig;

const roleLabels: Record<string, string> = {
  owner: "Sayt egasi",
  admin: "Administrator",
  teacher: "O'qituvchi",
  student: "O'quvchi",
  parent: "Ota-ona",
  receptionist: "Qabulxona",
};

const paymentStatusLabels: Record<string, string> = {
  paid: "To'langan",
  partial: "Qisman",
  unpaid: "To'lanmagan",
  exempt: "Ozod",
  deferred: "Keyinga",
};

async function api<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    let message = "Xatolik yuz berdi";
    try {
      const body = await res.json();
      message = body?.error || message;
    } catch {
      /* ignore */
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export default function OwnerCenterDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TabKey>("umumiy");
  const [search, setSearch] = useState("");
  const [credentialsOpen, setCredentialsOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [credentials, setCredentials] = useState<{
    username: string; password: string; created?: boolean;
  } | null>(null);
  const [adminForm, setAdminForm] = useState({ username: "", password: "" });
  const [openChatId, setOpenChatId] = useState<number | null>(null);
  const [openThread, setOpenThread] = useState<{ userA: ThreadUser; userB: ThreadUser } | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery<CenterDetail>({
    queryKey: ["owner-center", id],
    queryFn: () => api<CenterDetail>(`/api/owner/centers/${id}`),
    enabled: Boolean(id),
  });

  const { data: groupChats = [], isLoading: chatsLoading } = useQuery<GroupChatSummary[]>({
    queryKey: ["owner-center-chats", id],
    queryFn: () => api<GroupChatSummary[]>(`/api/group-chats?centerId=${id}`),
    enabled: Boolean(id) && tab === "chatlar",
  });

  const { data: conversations = [], isLoading: conversationsLoading } = useQuery<Conversation[]>({
    queryKey: ["owner-center-conversations", id],
    queryFn: () => api<Conversation[]>(`/api/owner/messages?centerId=${id}`),
    enabled: Boolean(id) && tab === "chatlar",
  });

  const refreshChats = () => {
    queryClient.invalidateQueries({ queryKey: ["owner-center-chats", id] });
    queryClient.invalidateQueries({ queryKey: ["owner-center-conversations", id] });
  };

  async function saveAdminCredentials() {
    setSaving(true);
    try {
      const result = await api<{
        username: string; password: string; created: boolean;
      }>(`/api/owner/centers/${id}/admin`, {
        method: "POST",
        body: JSON.stringify({
          username: adminForm.username.trim(),
          password: adminForm.password || undefined,
        }),
      });
      setCredentials(result);
      await queryClient.invalidateQueries({ queryKey: ["owner-center", id] });
      await queryClient.invalidateQueries({ queryKey: ["owner-centers"] });
    } catch (err) {
      toast({
        title: "Saqlanmadi",
        description: (err as Error).message,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  function openCredentials() {
    setAdminForm({
      username: data?.admin?.username || "",
      password: "",
    });
    setCredentials(null);
    setCredentialsOpen(true);
  }

  async function copyCredentials() {
    if (!credentials) return;
    const text = `Login: ${credentials.username}\nParol: ${credentials.password}`;
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: "Nusxalandi" });
    } catch {
      toast({ title: "Nusxalab bo'lmadi", variant: "destructive" });
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-64" />
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-28" />)}
        </div>
        <Skeleton className="h-72" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="space-y-4">
        <Link href="/owner/centers">
          <Button variant="ghost" size="sm" className="gap-2">
            <ArrowLeft className="h-4 w-4" /> Markazlar
          </Button>
        </Link>
        <Card>
          <CardContent className="flex items-center justify-between gap-3 py-8">
            <div className="flex items-center gap-3 text-destructive">
              <ShieldAlert className="h-5 w-5" />
              {(error as Error)?.message || "Markaz topilmadi"}
            </div>
            <Button variant="outline" onClick={() => refetch()}>
              <RefreshCw className="mr-2 h-4 w-4" /> Qayta yuklash
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const term = search.trim().toLowerCase();
  const students = data.students.filter(
    (s) => !term ||
      `${s.firstName} ${s.lastName}`.toLowerCase().includes(term) ||
      (s.groupName || "").toLowerCase().includes(term),
  );
  const teachers = data.teachers.filter(
    (t) => !term ||
      `${t.firstName} ${t.lastName}`.toLowerCase().includes(term) ||
      (t.subjectName || "").toLowerCase().includes(term),
  );
  const groups = data.groups.filter(
    (g) => !term ||
      g.name.toLowerCase().includes(term) ||
      (g.teacherName || "").toLowerCase().includes(term),
  );
  const subjects = data.subjects.filter(
    (s) => !term || s.name.toLowerCase().includes(term),
  );
  const payments = data.recentPayments.filter(
    (p) => !term ||
      p.studentName.toLowerCase().includes(term) ||
      (p.groupName || "").toLowerCase().includes(term),
  );

  const chartData = data.paymentTrend.map((row) => ({
    label: formatMonth(row.month).split(" ")[0],
    revenue: row.revenue,
    expected: row.expected,
  }));

  const needsSearch = !["umumiy", "natijalar", "chatlar"].includes(tab);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <Link href="/owner/centers">
            <Button variant="ghost" size="sm" className="gap-2 -ml-2">
              <ArrowLeft className="h-4 w-4" /> Markazlar
            </Button>
          </Link>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Building2 className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-serif font-bold tracking-tight">
                {data.name}
              </h1>
              <p className="text-sm text-muted-foreground">
                {data.directorName || data.address || "Markaz ma'lumotlari"}
              </p>
            </div>
            <Badge variant={data.isActive ? "default" : "secondary"}>
              {data.isActive ? "faol" : "faol emas"}
            </Badge>
          </div>
        </div>
        <Button variant="outline" className="gap-2" onClick={openCredentials}>
          <KeyRound className="h-4 w-4" /> Admin login/parol
        </Button>
      </div>

      {/* KPI kartochkalari */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <KpiCard icon={Users} label="O'quvchilar" value={String(data.studentCount)} />
        <KpiCard icon={UserSquare} label="O'qituvchilar" value={String(data.teacherCount)} />
        <KpiCard icon={Landmark} label="Guruhlar" value={String(data.groupCount)} />
        <KpiCard icon={BookOpen} label="Fanlar" value={String(data.subjectCount)} />
        <KpiCard icon={TrendingUp} label="O'rtacha baho" value={String(data.avgGrade)} />
        <KpiCard icon={GraduationCap} label="Davomat" value={`${data.attendanceRate}%`} />
        <KpiCard icon={Banknote} label="Umumiy tushum" value={formatUZS(data.revenue)} />
        <KpiCard
          icon={CreditCard}
          label="Qarzdorlik"
          value={formatUZS(data.debt)}
          tone="danger"
        />
      </div>

      {/* Tab tugmalari */}
      <div className="flex gap-1 overflow-x-auto rounded-lg border bg-muted/40 p-1">
        {TABS.map((item) => (
          <button
            key={item.key}
            onClick={() => { setTab(item.key); setSearch(""); }}
            className={
              "shrink-0 rounded-md px-3 py-1.5 text-sm font-medium transition-colors " +
              (tab === item.key
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground")
            }
          >
            {item.label}
          </button>
        ))}
      </div>

      {needsSearch && (
        <div className="relative max-w-sm">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Qidirish..."
            className="pl-8"
          />
        </div>
      )}

      {tab === "umumiy" && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>To'lovlar dinamikasi</CardTitle>
              <CardDescription>Oxirgi 6 oy bo'yicha tushum</CardDescription>
            </CardHeader>
            <CardContent>
              {chartData.length === 0 ? (
                <div className="flex h-56 items-center justify-center text-sm text-muted-foreground">
                  To'lov ma'lumotlari yo'q
                </div>
              ) : (
                <ChartContainer config={trendConfig} className="h-[260px] w-full">
                  <BarChart data={chartData} margin={{ left: 4, right: 8, top: 8 }}>
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      tickMargin={8}
                      width={54}
                      tickFormatter={(v) => formatShort(Number(v))}
                    />
                    <ChartTooltip
                      content={<ChartTooltipContent formatter={(v) => formatUZS(Number(v))} />}
                    />
                    <Bar dataKey="revenue" fill="var(--color-revenue)" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="expected" fill="var(--color-expected)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ChartContainer>
              )}
            </CardContent>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Markaz hisobi</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <InfoRow label="Shu oy tushum" value={formatUZS(data.monthRevenue)} />
                <InfoRow label="Kutilgan summa" value={formatUZS(data.expected)} />
                <InfoRow label="Abonent to'lovi" value={formatUZS(data.subscriptionFee)} />
                <InfoRow label="O'quvchi to'lovi" value={formatUZS(data.monthlyFee)} />
                <InfoRow label="To'lovlar soni" value={String(data.paymentCount)} />
                <InfoRow
                  label="Oxirgi to'lov"
                  value={data.lastPaymentDate || "—"}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Hisoblar</CardTitle>
                <CardDescription>{data.accountCount} ta hisob</CardDescription>
              </CardHeader>
              <CardContent className="space-y-1.5 text-sm">
                {Object.keys(data.accountRoles).length === 0 && (
                  <p className="text-muted-foreground">Hisoblar yo'q</p>
                )}
                {Object.entries(data.accountRoles).map(([role, count]) => (
                  <div key={role} className="flex items-center justify-between">
                    <span className="text-muted-foreground">
                      {roleLabels[role] || role}
                    </span>
                    <span className="font-medium">{count}</span>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Administrator</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-sm">
                {data.admin ? (
                  <>
                    <div className="font-medium">
                      {data.admin.firstName} {data.admin.lastName}
                    </div>
                    <code className="block rounded bg-muted px-2 py-1 font-mono text-xs">
                      {data.admin.username}
                    </code>
                    <div className="text-xs text-muted-foreground">
                      {data.admin.lastLogin
                        ? `Oxirgi kirish: ${new Date(data.admin.lastLogin).toLocaleString("uz-UZ")}`
                        : "Hali kirmagan"}
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-2 w-full gap-2"
                      onClick={openCredentials}
                    >
                      <KeyRound className="h-3.5 w-3.5" /> Parolni yangilash
                    </Button>
                  </>
                ) : (
                  <div className="space-y-2">
                    <p className="text-muted-foreground">Admin hisobi yo'q</p>
                    <Button
                      size="sm"
                      className="w-full gap-2"
                      onClick={openCredentials}
                    >
                      <KeyRound className="h-3.5 w-3.5" /> Yaratish
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {tab === "oquvchilar" && (
        <DataTable
          head={["O'quvchi", "Login", "Guruh"]}
          empty="O'quvchi topilmadi"
          rows={students.map((s) => [
            <span className="font-medium">{s.firstName} {s.lastName}</span>,
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">{s.username}</code>,
            s.groupName || "—",
          ])}
        />
      )}

      {tab === "oqituvchilar" && (
        <DataTable
          head={["O'qituvchi", "Login", "Fan", "Guruhlar", "O'quvchilar"]}
          empty="O'qituvchi topilmadi"
          rows={teachers.map((t) => [
            <span className="font-medium">{t.firstName} {t.lastName}</span>,
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">{t.username}</code>,
            t.subjectName || "—",
            String(t.groupCount),
            String(t.studentCount),
          ])}
        />
      )}

      {tab === "guruhlar" && (
        <DataTable
          head={["Guruh", "Fan", "O'qituvchi", "O'quvchilar", "Holat", "Boshlanish"]}
          empty="Guruh topilmadi"
          rows={groups.map((g) => [
            <span className="font-medium">{g.name}</span>,
            g.subjectName || "—",
            g.teacherName || "—",
            String(g.studentCount),
            <Badge variant={g.active ? "default" : "secondary"}>
              {g.active ? "faol" : "nofaol"}
            </Badge>,
            g.startDate || "—",
          ])}
        />
      )}

      {tab === "fanlar" && (
        <DataTable
          head={["Fan", "Guruhlar", "O'quvchilar", "O'rtacha baho"]}
          empty="Fan topilmadi"
          rows={subjects.map((s) => [
            <span className="font-medium">{s.name}</span>,
            String(s.groupCount),
            String(s.studentCount),
            String(s.avgGrade),
          ])}
        />
      )}

      {tab === "tolovlar" && (
        <DataTable
          head={["O'quvchi", "Guruh", "Oy", "Summa", "To'langan", "Holat"]}
          empty="To'lov topilmadi"
          rows={payments.map((p) => [
            <span className="font-medium">{p.studentName}</span>,
            p.groupName || "—",
            formatMonth(p.month),
            formatUZS(p.amount),
            formatUZS(p.paidAmount),
            <Badge variant={p.status === "paid" ? "default" : "secondary"}>
              {paymentStatusLabels[p.status] || p.status}
            </Badge>,
          ])}
        />
      )}

      {tab === "natijalar" && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Fanlar bo'yicha natijalar</CardTitle>
              <CardDescription>
                O'rtacha baho bo'yicha markazdagi fanlar reytingi
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0 sm:p-6">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Fan</TableHead>
                      <TableHead>Guruhlar</TableHead>
                      <TableHead>O'quvchilar</TableHead>
                      <TableHead>O'rtacha baho</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {subjects.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                          Ma'lumot yo'q
                        </TableCell>
                      </TableRow>
                    )}
                    {[...subjects]
                      .sort((a, b) => b.avgGrade - a.avgGrade)
                      .map((s, index) => (
                        <TableRow key={s.id}>
                          <TableCell className="font-medium">
                            {index === 0 && <Badge className="mr-2">Eng yaxshi</Badge>}
                            {s.name}
                          </TableCell>
                          <TableCell>{s.groupCount}</TableCell>
                          <TableCell>{s.studentCount}</TableCell>
                          <TableCell className="font-semibold">{s.avgGrade}</TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "chatlar" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessagesSquare className="h-5 w-5 text-primary" />
                Guruh chatlari
              </CardTitle>
              <CardDescription>
                Markaz guruhlaridagi yozishmalar — keraksiz xabarlarni o'chirish mumkin
              </CardDescription>
            </CardHeader>
            <CardContent>
              {chatsLoading ? (
                <p className="py-6 text-center text-sm text-muted-foreground">Yuklanmoqda...</p>
              ) : groupChats.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Guruh chatlari yo'q.
                </p>
              ) : (
                <div className="space-y-2">
                  {groupChats.map((chat) => (
                    <button
                      key={chat.id}
                      onClick={() => setOpenChatId(chat.id)}
                      className="flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-muted/50"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                        <Users className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">
                          {chat.groupName || chat.name}
                        </div>
                        <div className="truncate text-xs text-muted-foreground">
                          {chat.lastMessage || "Xabarlar yo'q"}
                        </div>
                      </div>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {chat.memberCount} a'zo
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageSquare className="h-5 w-5 text-primary" />
                Shaxsiy yozishmalar
              </CardTitle>
              <CardDescription>
                O'qituvchi, o'quvchi va ota-onalar o'rtasidagi yozishmalar
              </CardDescription>
            </CardHeader>
            <CardContent>
              {conversationsLoading ? (
                <p className="py-6 text-center text-sm text-muted-foreground">Yuklanmoqda...</p>
              ) : conversations.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Shaxsiy yozishmalar yo'q.
                </p>
              ) : (
                <div className="space-y-2">
                  {conversations.map((conv) => (
                    <button
                      key={`${conv.userA.id}-${conv.userB.id}`}
                      onClick={() => setOpenThread({ userA: conv.userA, userB: conv.userB })}
                      className="flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-muted/50"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                        <MessageSquare className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">
                          {conv.userA.name} ↔ {conv.userB.name}
                        </div>
                        <div className="truncate text-xs text-muted-foreground">
                          {conv.lastMessage || "—"}
                        </div>
                      </div>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {conv.messageCount} xabar
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <GroupChatDialog
        chatId={openChatId}
        onClose={() => setOpenChatId(null)}
        onChanged={refreshChats}
      />
      <PrivateThreadDialog
        thread={openThread}
        onClose={() => setOpenThread(null)}
        onChanged={refreshChats}
      />

      <Dialog open={credentialsOpen} onOpenChange={setCredentialsOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-primary" />
              Administrator login/parol
            </DialogTitle>
            <DialogDescription>
              Login va parol butun tizim bo'yicha noyob bo'ladi. Parolni bo'sh
              qoldirsangiz, yangi tasodifiy parol yaratiladi.
            </DialogDescription>
          </DialogHeader>

          {credentials ? (
            <div className="space-y-3">
              <div className="rounded-lg border bg-muted/50 p-4 space-y-2 text-sm">
                <div>
                  <span className="text-muted-foreground">Login: </span>
                  <code className="font-mono font-semibold">{credentials.username}</code>
                </div>
                <div>
                  <span className="text-muted-foreground">Parol: </span>
                  <code className="font-mono font-semibold">{credentials.password}</code>
                </div>
              </div>
              <p className="text-xs text-amber-600">
                Bu parolni hozir nusxalab oling. Keyin ko'rish uchun qayta
                yangilash kerak bo'ladi.
              </p>
              <Button className="w-full" onClick={copyCredentials}>
                Nusxalash
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="admin-username">Login</Label>
                <Input
                  id="admin-username"
                  value={adminForm.username}
                  onChange={(e) => setAdminForm({ ...adminForm, username: e.target.value })}
                  placeholder="Bo'sh qoldirilsa avtomatik yaratiladi"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="admin-password">Yangi parol</Label>
                <Input
                  id="admin-password"
                  type="text"
                  value={adminForm.password}
                  onChange={(e) => setAdminForm({ ...adminForm, password: e.target.value })}
                  placeholder="Bo'sh qoldirilsa avtomatik yaratiladi"
                />
              </div>
            </div>
          )}

          <DialogFooter>
            {credentials ? (
              <Button variant="outline" onClick={() => setCredentialsOpen(false)}>
                Yopish
              </Button>
            ) : (
              <>
                <Button variant="outline" onClick={() => setCredentialsOpen(false)}>
                  Bekor qilish
                </Button>
                <Button onClick={saveAdminCredentials} disabled={saving}>
                  {saving ? "Saqlanmoqda..." : "Saqlash"}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function KpiCard({
  icon: Icon, label, value, tone,
}: {
  icon: React.ElementType;
  label: string;
  value: string;
  tone?: "danger";
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <div
          className={
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg " +
            (tone === "danger"
              ? "bg-destructive/10 text-destructive"
              : "bg-primary/10 text-primary")
          }
        >
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <div className="truncate text-xs text-muted-foreground">{label}</div>
          <div className="truncate text-sm font-semibold sm:text-base">{value}</div>
        </div>
      </CardContent>
    </Card>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium text-right">{value}</span>
    </div>
  );
}

function DataTable({
  head, rows, empty,
}: {
  head: string[];
  rows: React.ReactNode[][];
  empty: string;
}) {
  return (
    <Card>
      <CardContent className="p-0 sm:p-6">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                {head.map((cell) => (
                  <TableHead key={cell}>{cell}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={head.length}
                    className="py-8 text-center text-muted-foreground"
                  >
                    {empty}
                  </TableCell>
                </TableRow>
              )}
              {rows.map((row, index) => (
                <TableRow key={index}>
                  {row.map((cell, cellIndex) => (
                    <TableCell key={cellIndex}>{cell}</TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

function GroupChatDialog({
  chatId, onClose, onChanged,
}: {
  chatId: number | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { toast } = useToast();
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const { data, isLoading, refetch } = useQuery<GroupChatDetail>({
    queryKey: ["owner-chat-detail", chatId],
    queryFn: () => api<GroupChatDetail>(`/api/group-chats/${chatId}`),
    enabled: !!chatId,
  });

  async function remove(msgId: number) {
    if (!confirm("Bu xabarni o'chirishni tasdiqlaysizmi?")) return;
    setDeletingId(msgId);
    try {
      await deleteRequest(`/api/group-chats/messages/${msgId}`);
      toast({ title: "Xabar o'chirildi" });
      await refetch();
      onChanged();
    } catch (err) {
      toast({
        title: "Xatolik",
        description: (err as Error).message,
        variant: "destructive",
      });
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <Dialog open={!!chatId} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{data?.name || "Guruh chati"}</DialogTitle>
          <DialogDescription>Xabarlarni ko'rish va o'chirish</DialogDescription>
        </DialogHeader>
        <div className="max-h-[55vh] space-y-3 overflow-y-auto rounded-md border p-3">
          {isLoading ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Yuklanmoqda...</p>
          ) : !data?.messages?.length ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Xabarlar yo'q.</p>
          ) : (
            data.messages.map((m) => (
              <div key={m.id} className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">{m.senderName}</span>
                    <span className="text-[10px] uppercase text-muted-foreground">
                      {roleLabels[m.senderRole] || m.senderRole}
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      {m.createdAt ? format(new Date(m.createdAt), "dd.MM.yyyy HH:mm") : ""}
                    </span>
                  </div>
                  {m.content && <div className="break-words text-sm">{m.content}</div>}
                  {m.mediaUrl && (
                    m.mediaType === "image" ? (
                      <img src={m.mediaUrl} alt="" className="mt-1 max-h-40 rounded" />
                    ) : (
                      <a
                        href={m.mediaUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-primary underline"
                      >
                        📎 Media
                      </a>
                    )
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 shrink-0 text-destructive"
                  disabled={deletingId === m.id}
                  onClick={() => remove(m.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PrivateThreadDialog({
  thread, onClose, onChanged,
}: {
  thread: { userA: ThreadUser; userB: ThreadUser } | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { toast } = useToast();
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const { data, isLoading, refetch } = useQuery<PrivateThread>({
    queryKey: ["owner-private-thread", thread?.userA.id, thread?.userB.id],
    queryFn: () =>
      api<PrivateThread>(
        `/api/owner/messages/thread?userA=${thread!.userA.id}&userB=${thread!.userB.id}`,
      ),
    enabled: !!thread,
  });

  async function remove(msgId: number) {
    if (!confirm("Bu xabarni o'chirishni tasdiqlaysizmi?")) return;
    setDeletingId(msgId);
    try {
      await deleteRequest(`/api/owner/messages/${msgId}`);
      toast({ title: "Xabar o'chirildi" });
      await refetch();
      onChanged();
    } catch (err) {
      toast({
        title: "Xatolik",
        description: (err as Error).message,
        variant: "destructive",
      });
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <Dialog open={!!thread} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {thread ? `${thread.userA.name} ↔ ${thread.userB.name}` : "Yozishma"}
          </DialogTitle>
          <DialogDescription>Shaxsiy yozishmalarni ko'rish va o'chirish</DialogDescription>
        </DialogHeader>
        <div className="max-h-[55vh] space-y-3 overflow-y-auto rounded-md border p-3">
          {isLoading ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Yuklanmoqda...</p>
          ) : !data?.messages?.length ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Xabarlar yo'q.</p>
          ) : (
            data.messages.map((m) => (
              <div key={m.id} className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">{m.senderName}</span>
                    <span className="text-[10px] text-muted-foreground">
                      {m.createdAt ? format(new Date(m.createdAt), "dd.MM.yyyy HH:mm") : ""}
                    </span>
                  </div>
                  <div className="break-words text-sm">{m.content}</div>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 shrink-0 text-destructive"
                  disabled={deletingId === m.id}
                  onClick={() => remove(m.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
