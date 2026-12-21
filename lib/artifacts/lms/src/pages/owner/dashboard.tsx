import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig,
} from "@/components/ui/chart";
import {
  Bar, BarChart, CartesianGrid, XAxis, YAxis,
} from "recharts";
import {
  AlertCircle, ArrowRight, Award, Banknote, BookOpen, Building2, CreditCard,
  GraduationCap, Landmark, TrendingUp, UserSquare, Users,
} from "lucide-react";
import { formatMonth } from "@/lib/payment-utils";

function formatUZS(amount: number): string {
  return (amount || 0).toLocaleString("uz-UZ").replace(/,/g, " ") + " so'm";
}

function formatShort(amount: number): string {
  const value = amount || 0;
  if (value >= 1_000_000_000) return (value / 1_000_000_000).toFixed(1) + " mlrd";
  if (value >= 1_000_000) return (value / 1_000_000).toFixed(1) + " mln";
  if (value >= 1_000) return Math.round(value / 1_000) + " ming";
  return String(value);
}

type CenterStat = {
  id: number;
  name: string;
  address: string | null;
  phone: string | null;
  directorName: string | null;
  monthlyFee: number;
  subscriptionFee: number;
  isActive: boolean;
  studentCount: number;
  groupCount: number;
  teacherCount: number;
  subjectCount: number;
  avgGrade: number;
  attendanceRate: number;
  revenue: number;
  monthRevenue: number;
  expected: number;
  debt: number;
  paymentCount: number;
  lastPaymentDate: string | null;
};

type Overview = {
  kpis: {
    totalRevenue: number;
    monthRevenue: number;
    totalExpected: number;
    totalDebt: number;
    paymentCount: number;
    totalCenters: number;
    activeCenters: number;
    totalStudents: number;
    activeGroups: number;
    unassignedStudents: number;
    monthlySubscription: number;
    totalTeachers: number;
    totalSubjects: number;
    avgGrade: number;
    attendanceRate: number;
  };
  centers: CenterStat[];
  trend: { month: string; revenue: number; expected: number; paymentCount: number }[];
  recentPayments: {
    id: number;
    studentName: string;
    groupName: string | null;
    centerName: string;
    amount: number;
    paidAmount: number;
    status: string;
    month: string;
    paidDate: string | null;
  }[];
};

const statusLabels: Record<string, string> = {
  paid: "To'langan",
  partial: "Qisman",
  unpaid: "To'lanmagan",
  exempt: "To'lovdan ozod",
  deferred: "Keyinga qoldirilgan",
};

const trendConfig = {
  revenue: { label: "Tushgan", color: "hsl(var(--primary))" },
  expected: { label: "Kutilgan", color: "hsl(var(--muted-foreground))" },
} satisfies ChartConfig;

export default function OwnerDashboardPage() {
  const { data, isLoading, isError, error } = useQuery<Overview>({
    queryKey: ["owner-overview"],
    queryFn: async () => {
      const res = await fetch("/api/owner/overview", { credentials: "include" });
      if (!res.ok) throw new Error("Daromad ma'lumotlarini yuklab bo'lmadi");
      return res.json();
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-serif font-bold tracking-tight">Sayt egasi paneli</h1>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-32 rounded-xl" />)}
        </div>
        <Skeleton className="h-[360px] rounded-xl" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="space-y-4">
        <h1 className="text-3xl font-serif font-bold tracking-tight">Sayt egasi paneli</h1>
        <Card>
          <CardContent className="flex items-center gap-3 py-8 text-destructive">
            <AlertCircle className="h-5 w-5" />
            {(error as Error)?.message || "Xatolik yuz berdi"}
          </CardContent>
        </Card>
      </div>
    );
  }

  const { kpis, centers, trend, recentPayments } = data;
  const maxCenterRevenue = Math.max(1, ...centers.map((c) => c.revenue));
  const chartData = trend.map((t) => ({ ...t, label: formatMonth(t.month) }));
  const rankedCenters = [...centers]
    .filter((c) => c.studentCount > 0)
    .sort((a, b) => b.avgGrade - a.avgGrade);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-serif font-bold tracking-tight">Sayt egasi paneli</h1>
          <p className="text-muted-foreground mt-1">
            Barcha o'quv markazlari bo'yicha daromad, qarzdorlik va o'quvchilar nazorati.
          </p>
        </div>
        <Link href="/owner/centers">
          <Button className="gap-2">
            <Building2 className="h-4 w-4" />
            Markazlarni boshqarish
          </Button>
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Umumiy tushum</CardTitle>
            <Landmark className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-serif">{formatUZS(kpis.totalRevenue)}</div>
            <p className="text-xs text-muted-foreground mt-1">{kpis.paymentCount} ta to'lovdan</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Shu oy tushumi</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-serif text-primary">{formatUZS(kpis.monthRevenue)}</div>
            <p className="text-xs text-muted-foreground mt-1">joriy oy uchun</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Jami qarzdorlik</CardTitle>
            <Banknote className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-serif text-destructive">{formatUZS(kpis.totalDebt)}</div>
            <p className="text-xs text-muted-foreground mt-1">to'lanmagan qoldiq</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Markazlar</CardTitle>
            <Building2 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-serif">
              {kpis.activeCenters} / {kpis.totalCenters}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              faol / jami • {kpis.totalStudents} o'quvchi
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Oylik abonent</CardTitle>
            <Banknote className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-serif">
              {formatUZS(kpis.monthlySubscription)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              faol markazlardan oylik tushum
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">O'qituvchilar</CardTitle>
            <UserSquare className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-serif">{kpis.totalTeachers}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {kpis.totalSubjects} fan • {kpis.activeGroups} faol guruh
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">O'rtacha baho</CardTitle>
            <Award className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-serif">{kpis.avgGrade}</div>
            <p className="text-xs text-muted-foreground mt-1">
              barcha markazlar bo'yicha
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Davomat</CardTitle>
            <GraduationCap className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-serif">{kpis.attendanceRate}%</div>
            <p className="text-xs text-muted-foreground mt-1">
              o'rtacha davomat darajasi
            </p>
          </CardContent>
        </Card>
      </div>

      {kpis.unassignedStudents > 0 && (
        <Card className="border-amber-300 bg-amber-50/60 dark:bg-amber-950/20">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="flex items-center gap-3 text-sm">
              <AlertCircle className="h-5 w-5 text-amber-600" />
              <span>
                <strong>{kpis.unassignedStudents} ta o'quvchi</strong> hech qanday markazga biriktirilmagan.
                Ularning to'lovlari markaz daromadiga qo'shilmaydi.
              </span>
            </div>
            <Link href="/owner/centers">
              <Button variant="outline" size="sm" className="gap-1">
                Biriktirish <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Oylik tushum dinamikasi</CardTitle>
            <CardDescription>Oxirgi 6 oy: tushgan va kutilgan summalar</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={trendConfig} className="h-[300px] w-full">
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
                  content={
                    <ChartTooltipContent
                      formatter={(value, name) => (
                        <div className="flex w-full items-center justify-between gap-3">
                          <span className="text-muted-foreground">
                            {trendConfig[name as keyof typeof trendConfig]?.label || name}
                          </span>
                          <span className="font-mono font-medium">{formatUZS(Number(value))}</span>
                        </div>
                      )}
                    />
                  }
                />
                <Bar dataKey="expected" fill="var(--color-expected)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="revenue" fill="var(--color-revenue)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Markazlar kesimida</CardTitle>
              <CardDescription>Umumiy tushum bo'yicha</CardDescription>
            </div>
            <Link href="/owner/centers">
              <Button variant="ghost" size="sm" className="gap-1">
                Barchasi <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-4">
            {centers.length === 0 && (
              <p className="text-sm text-muted-foreground py-6 text-center">
                Hozircha markaz qo'shilmagan.
              </p>
            )}
            {centers.map((center) => (
              <div key={center.id} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="truncate font-medium">{center.name}</span>
                    {!center.isActive && <Badge variant="secondary">faol emas</Badge>}
                  </div>
                  <span className="shrink-0 font-mono text-xs">{formatUZS(center.revenue)}</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${Math.round((center.revenue / maxCenterRevenue) * 100)}%` }}
                  />
                </div>
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>{center.studentCount} o'quvchi • {center.groupCount} guruh</span>
                  <span>oy: {formatUZS(center.monthRevenue)}</span>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Award className="h-5 w-5 text-primary" />
            Markazlar natijalari reytingi
          </CardTitle>
          <CardDescription>
            O'rtacha baho va davomat bo'yicha taqqoslash
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {rankedCenters.length === 0 && (
            <p className="py-4 text-center text-sm text-muted-foreground">
              Natijalar uchun ma'lumot yo'q.
            </p>
          )}
          {rankedCenters.map((center, index) => (
            <Link key={center.id} href={`/owner/centers/${center.id}`}>
              <div className="flex cursor-pointer flex-wrap items-center gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/50">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                  {index + 1}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{center.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {center.studentCount} o'quvchi • {center.teacherCount} o'qituvchi •{" "}
                    {center.groupCount} guruh • {center.subjectCount} fan
                  </div>
                </div>
                <div className="flex items-center gap-4 text-right text-sm">
                  <div>
                    <div className="font-semibold">{center.avgGrade}</div>
                    <div className="text-xs text-muted-foreground">baho</div>
                  </div>
                  <div>
                    <div className="font-semibold">{center.attendanceRate}%</div>
                    <div className="text-xs text-muted-foreground">davomat</div>
                  </div>
                  {index === 0 && (
                    <Badge className="bg-amber-500 hover:bg-amber-500">Yetakchi</Badge>
                  )}
                </div>
              </div>
            </Link>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>So'nggi to'lovlar</CardTitle>
            <CardDescription>Barcha markazlar bo'yicha eng yangi tushumlar</CardDescription>
          </div>
          <Link href="/owner/payments">
            <Button variant="ghost" size="sm" className="gap-1">
              <CreditCard className="h-4 w-4" /> To'lovlar
            </Button>
          </Link>
        </CardHeader>
        <CardContent className="p-0 sm:p-6">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>O'quvchi</TableHead>
                  <TableHead className="hidden sm:table-cell">Markaz</TableHead>
                  <TableHead>Oy</TableHead>
                  <TableHead>Holat</TableHead>
                  <TableHead className="text-right">To'langan</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentPayments.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                      Hozircha to'lovlar yo'q.
                    </TableCell>
                  </TableRow>
                )}
                {recentPayments.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>
                      <div className="font-medium">{p.studentName}</div>
                      <div className="text-xs text-muted-foreground sm:hidden">{p.centerName}</div>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">{p.centerName}</TableCell>
                    <TableCell>{formatMonth(p.month)}</TableCell>
                    <TableCell>
                      <Badge
                        variant={p.status === "paid" ? "default" : p.status === "partial" ? "secondary" : "outline"}
                      >
                        {statusLabels[p.status] || p.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {formatUZS(p.paidAmount)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-3 py-5">
            <Users className="h-8 w-8 text-primary/70" />
            <div>
              <div className="text-xl font-bold">{kpis.totalStudents}</div>
              <div className="text-xs text-muted-foreground">Jami o'quvchilar</div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 py-5">
            <Building2 className="h-8 w-8 text-primary/70" />
            <div>
              <div className="text-xl font-bold">{kpis.activeGroups}</div>
              <div className="text-xs text-muted-foreground">Faol guruhlar</div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 py-5">
            <Banknote className="h-8 w-8 text-primary/70" />
            <div>
              <div className="text-xl font-bold">{formatUZS(kpis.totalExpected)}</div>
              <div className="text-xs text-muted-foreground">Jami kutilgan summa</div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
