import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowRight, Award, Banknote, BookOpen, Building2, Copy, KeyRound, Pencil,
  Plus, Trash2, Users, Landmark, AlertCircle, Search, RefreshCw, UserSquare,
} from "lucide-react";

function formatUZS(amount: number): string {
  return (amount || 0).toLocaleString("uz-UZ").replace(/,/g, " ") + " so'm";
}

type Center = {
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
};

type CenterStudent = {
  id: number;
  firstName: string;
  lastName: string;
  groupName: string | null;
  centerId: number | null;
  centerName: string | null;
  effectiveCenterName: string | null;
};

type FormState = {
  name: string;
  address: string;
  phone: string;
  directorName: string;
  monthlyFee: string;
  subscriptionFee: string;
  notes: string;
  isActive: boolean;
  adminFirstName: string;
  adminLastName: string;
  adminUsername: string;
  adminPassword: string;
};

const emptyForm: FormState = {
  name: "",
  address: "",
  phone: "",
  directorName: "",
  monthlyFee: "500000",
  subscriptionFee: "0",
  notes: "",
  isActive: true,
  adminFirstName: "",
  adminLastName: "",
  adminUsername: "",
  adminPassword: "",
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

export default function OwnerCentersPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Center | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [filterCenter, setFilterCenter] = useState("all");
  const [credentials, setCredentials] = useState<{
    centerName: string; username: string; password: string;
  } | null>(null);
  const [credentialsLoading, setCredentialsLoading] = useState<number | null>(null);

  const centersQuery = useQuery<Center[]>({
    queryKey: ["owner-centers"],
    queryFn: () => api<Center[]>("/api/owner/centers"),
  });

  const studentsQuery = useQuery<CenterStudent[]>({
    queryKey: ["owner-students"],
    queryFn: () => api<CenterStudent[]>("/api/owner/students"),
  });

  const centers = centersQuery.data || [];
  const students = studentsQuery.data || [];

  const filteredStudents = useMemo(() => {
    const term = search.trim().toLowerCase();
    return students.filter((s) => {
      if (filterCenter === "none" && s.centerId !== null) return false;
      if (filterCenter !== "all" && filterCenter !== "none" && String(s.centerId) !== filterCenter) {
        return false;
      }
      if (!term) return true;
      return (
        `${s.firstName} ${s.lastName}`.toLowerCase().includes(term) ||
        (s.groupName || "").toLowerCase().includes(term)
      );
    });
  }, [students, search, filterCenter]);

  const unassigned = students.filter((s) => s.centerId === null).length;

  const bestCenterId = useMemo(() => {
    let best: Center | null = null;
    for (const center of centers) {
      if (center.studentCount === 0) continue;
      if (!best || center.avgGrade > best.avgGrade) best = center;
    }
    return best?.id ?? null;
  }, [centers]);

  const totalSubscription = centers.reduce(
    (sum, center) => sum + (center.isActive ? center.subscriptionFee || 0 : 0),
    0,
  );

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setDialogOpen(true);
  }

  function openEdit(center: Center) {
    setEditing(center);
    setForm({
      name: center.name,
      address: center.address || "",
      phone: center.phone || "",
      directorName: center.directorName || "",
      monthlyFee: String(center.monthlyFee ?? 0),
      subscriptionFee: String(center.subscriptionFee ?? 0),
      notes: center.notes || "",
      isActive: center.isActive,
      adminFirstName: "",
      adminLastName: "",
      adminUsername: "",
      adminPassword: "",
    });
    setDialogOpen(true);
  }

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["owner-centers"] }),
      queryClient.invalidateQueries({ queryKey: ["owner-students"] }),
      queryClient.invalidateQueries({ queryKey: ["owner-overview"] }),
    ]);
  }

  async function saveCenter() {
    if (!form.name.trim()) {
      toast({ title: "Markaz nomini kiriting", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      if (!editing && form.adminPassword && form.adminPassword.length < 6) {
        toast({
          title: "Admin paroli kamida 6 belgidan iborat bo'lishi kerak",
          variant: "destructive",
        });
        setSaving(false);
        return;
      }
      const payload = {
        name: form.name.trim(),
        address: form.address.trim(),
        phone: form.phone.trim(),
        directorName: form.directorName.trim(),
        monthlyFee: Number(form.monthlyFee) || 0,
        subscriptionFee: Number(form.subscriptionFee) || 0,
        notes: form.notes.trim(),
        isActive: form.isActive,
        adminFirstName: form.adminFirstName.trim(),
        adminLastName: form.adminLastName.trim(),
        adminUsername: form.adminUsername.trim(),
        adminPassword: form.adminPassword,
      };
      if (editing) {
        await api(`/api/owner/centers/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        toast({ title: "Markaz yangilandi" });
      } else {
        const created = await api<Center & {
          adminCredentials?: { username: string; password: string };
        }>("/api/owner/centers", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        toast({ title: "Yangi markaz qo'shildi" });
        if (created.adminCredentials) {
          setCredentials({
            centerName: created.name,
            username: created.adminCredentials.username,
            password: created.adminCredentials.password,
          });
        }
      }
      setDialogOpen(false);
      await refresh();
    } catch (error) {
      toast({
        title: "Saqlanmadi",
        description: (error as Error).message,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  async function removeCenter(center: Center) {
    if (
      !window.confirm(
        `"${center.name}" markazini o'chirishni tasdiqlaysizmi? Bu amalni bekor qilib bo'lmaydi.`,
      )
    ) {
      return;
    }
    try {
      await api(`/api/owner/centers/${center.id}`, { method: "DELETE" });
      toast({ title: "Markaz o'chirildi" });
      await refresh();
    } catch (error) {
      toast({
        title: "O'chirilmadi",
        description: (error as Error).message,
        variant: "destructive",
      });
    }
  }

  async function assignCenter(student: CenterStudent, value: string) {
    const centerId = value === "none" ? null : Number(value);
    try {
      await api(`/api/owner/students/${student.id}/center`, {
        method: "PATCH",
        body: JSON.stringify({ centerId }),
      });
      toast({
        title: "Biriktirildi",
        description: `${student.firstName} ${student.lastName} yangilandi`,
      });
      await refresh();
    } catch (error) {
      toast({
        title: "Biriktirilmadi",
        description: (error as Error).message,
        variant: "destructive",
      });
    }
  }

  async function generateAdminCredentials(center: Center) {
    if (
      !window.confirm(
        `${center.name} administratori uchun yangi parol yaratilsinmi? Eski parol ishlamaydi.`,
      )
    ) {
      return;
    }
    setCredentialsLoading(center.id);
    try {
      const result = await api<{ username: string; password: string }>(
        `/api/owner/centers/${center.id}/admin`,
        { method: "POST", body: JSON.stringify({}) },
      );
      setCredentials({
        centerName: center.name,
        username: result.username,
        password: result.password,
      });
      await refresh();
    } catch (error) {
      toast({
        title: "Yaratilmadi",
        description: (error as Error).message,
        variant: "destructive",
      });
    } finally {
      setCredentialsLoading(null);
    }
  }

  async function copyCredentials() {
    if (!credentials) return;
    try {
      await navigator.clipboard.writeText(
        `Markaz: ${credentials.centerName}\nLogin: ${credentials.username}\nParol: ${credentials.password}`,
      );
      toast({ title: "Nusxalandi" });
    } catch {
      toast({ title: "Nusxalab bo'lmadi", variant: "destructive" });
    }
  }

  if (centersQuery.isLoading) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-serif font-bold tracking-tight">O'quv markazlari</h1>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((i) => <Card key={i} className="h-56 animate-pulse" />)}
        </div>
      </div>
    );
  }

  if (centersQuery.isError) {
    return (
      <div className="space-y-4">
        <h1 className="text-3xl font-serif font-bold tracking-tight">O'quv markazlari</h1>
        <Card>
          <CardContent className="flex items-center justify-between gap-3 py-8">
            <div className="flex items-center gap-3 text-destructive">
              <AlertCircle className="h-5 w-5" />
              {(centersQuery.error as Error)?.message || "Ma'lumot yuklanmadi"}
            </div>
            <Button variant="outline" onClick={() => centersQuery.refetch()}>
              <RefreshCw className="mr-2 h-4 w-4" /> Qayta yuklash
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-serif font-bold tracking-tight">O'quv markazlari</h1>
          <p className="text-muted-foreground mt-1">
            Markazlarni qo'shing, tahrirlang va o'quvchilarni biriktiring.
          </p>
        </div>
        <Button onClick={openCreate} className="gap-2">
          <Plus className="h-4 w-4" /> Yangi markaz
        </Button>
      </div>

      <Card className="border-primary/20 bg-primary/5">
        <CardContent className="flex flex-wrap items-center gap-x-8 gap-y-2 py-4 text-sm">
          <span className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-primary" />
            <span className="text-muted-foreground">Markazlar:</span>
            <span className="font-semibold">{centers.length}</span>
          </span>
          <span className="flex items-center gap-2">
            <Banknote className="h-4 w-4 text-primary" />
            <span className="text-muted-foreground">Oylik abonent:</span>
            <span className="font-semibold">{formatUZS(totalSubscription)}</span>
          </span>
          <span className="flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" />
            <span className="text-muted-foreground">O'quvchilar:</span>
            <span className="font-semibold">
              {centers.reduce((sum, c) => sum + c.studentCount, 0)}
            </span>
          </span>
          <span className="text-xs text-muted-foreground">
            Markaz ustiga bosing — barcha bo'limlari ochiladi.
          </span>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {centers.map((center) => (
          <Card
            key={center.id}
            className="flex cursor-pointer flex-col transition-shadow hover:shadow-md"
            onClick={() => navigate(`/owner/centers/${center.id}`)}
          >
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <CardTitle className="truncate text-base">{center.name}</CardTitle>
                    <CardDescription className="truncate">
                      {center.directorName || center.address || "Manzil kiritilmagan"}
                    </CardDescription>
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <Badge variant={center.isActive ? "default" : "secondary"}>
                    {center.isActive ? "faol" : "faol emas"}
                  </Badge>
                  {bestCenterId === center.id && (
                    <Badge className="gap-1 bg-amber-500 hover:bg-amber-500">
                      <Award className="h-3 w-3" /> Natija yetakchisi
                    </Badge>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent className="flex-1 space-y-3">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-lg bg-muted/50 p-2.5">
                  <div className="text-xs text-muted-foreground">Umumiy tushum</div>
                  <div className="font-semibold">{formatUZS(center.revenue)}</div>
                </div>
                <div className="rounded-lg bg-muted/50 p-2.5">
                  <div className="text-xs text-muted-foreground">Shu oy</div>
                  <div className="font-semibold text-primary">{formatUZS(center.monthRevenue)}</div>
                </div>
                <div className="rounded-lg bg-muted/50 p-2.5">
                  <div className="text-xs text-muted-foreground">Qarzdorlik</div>
                  <div className="font-semibold text-destructive">{formatUZS(center.debt)}</div>
                </div>
                <div className="rounded-lg bg-muted/50 p-2.5">
                  <div className="text-xs text-muted-foreground">Abonent to'lovi</div>
                  <div className="font-semibold">{formatUZS(center.subscriptionFee)}</div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Users className="h-3.5 w-3.5" /> {center.studentCount} o'quvchi
                </span>
                <span className="flex items-center gap-1">
                  <UserSquare className="h-3.5 w-3.5" /> {center.teacherCount} o'qituvchi
                </span>
                <span className="flex items-center gap-1">
                  <Landmark className="h-3.5 w-3.5" /> {center.groupCount} guruh
                </span>
                <span className="flex items-center gap-1">
                  <BookOpen className="h-3.5 w-3.5" /> {center.subjectCount} fan
                </span>
                <span className="flex items-center gap-1 font-medium text-foreground">
                  <Award className="h-3.5 w-3.5" /> {center.avgGrade} baho
                </span>
              </div>
            </CardContent>
            <div className="flex gap-2 border-t p-3">
              <Button
                size="sm"
                className="flex-1 gap-1.5"
                onClick={(event) => {
                  event.stopPropagation();
                  navigate(`/owner/centers/${center.id}`);
                }}
              >
                Batafsil <ArrowRight className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                title="Admin login/parol"
                disabled={credentialsLoading === center.id}
                onClick={(event) => {
                  event.stopPropagation();
                  generateAdminCredentials(center);
                }}
              >
                <KeyRound className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                title="Tahrirlash"
                onClick={(event) => {
                  event.stopPropagation();
                  openEdit(center);
                }}
              >
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                title="O'chirish"
                className="text-destructive hover:text-destructive"
                onClick={(event) => {
                  event.stopPropagation();
                  removeCenter(center);
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </Card>
        ))}
        {centers.length === 0 && (
          <Card className="md:col-span-2 xl:col-span-3">
            <CardContent className="py-12 text-center text-muted-foreground">
              Hozircha markaz yo'q. "Yangi markaz" tugmasini bosing.
            </CardContent>
          </Card>
        )}
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>O'quvchilarni markazga biriktirish</CardTitle>
              <CardDescription>
                Har bir o'quvchining to'lovi biriktirilgan markaz daromadiga qo'shiladi.
                {unassigned > 0 && (
                  <span className="ml-1 font-medium text-amber-600">
                    {unassigned} ta o'quvchi biriktirilmagan.
                  </span>
                )}
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Qidirish..."
                  className="w-48 pl-8"
                />
              </div>
              <Select value={filterCenter} onValueChange={setFilterCenter}>
                <SelectTrigger className="w-48">
                  <SelectValue placeholder="Markaz" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Barcha markazlar</SelectItem>
                  <SelectItem value="none">Biriktirilmagan</SelectItem>
                  {centers.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0 sm:p-6">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>O'quvchi</TableHead>
                  <TableHead className="hidden sm:table-cell">Guruh</TableHead>
                  <TableHead>Markaz</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredStudents.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={3} className="py-8 text-center text-muted-foreground">
                      O'quvchi topilmadi.
                    </TableCell>
                  </TableRow>
                )}
                {filteredStudents.map((student) => (
                  <TableRow key={student.id}>
                    <TableCell>
                      <div className="font-medium">{student.firstName} {student.lastName}</div>
                      <div className="text-xs text-muted-foreground sm:hidden">
                        {student.groupName || "Guruhsiz"}
                      </div>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell text-muted-foreground">
                      {student.groupName || "—"}
                    </TableCell>
                    <TableCell>
                      <Select
                        value={student.centerId ? String(student.centerId) : "none"}
                        onValueChange={(value) => assignCenter(student, value)}
                      >
                        <SelectTrigger className="w-[150px] sm:w-[220px]">
                          <SelectValue placeholder="Tanlang" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Biriktirilmagan</SelectItem>
                          {centers.map((c) => (
                            <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Markazni tahrirlash" : "Yangi markaz"}</DialogTitle>
            <DialogDescription>
              Markaz ma'lumotlarini kiriting. Nom majburiy.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="center-name">Nomi *</Label>
              <Input
                id="center-name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Masalan: EduPro Chilonzor filiali"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="center-director">Direktor</Label>
                <Input
                  id="center-director"
                  value={form.directorName}
                  onChange={(e) => setForm({ ...form, directorName: e.target.value })}
                  placeholder="F.I.Sh."
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="center-phone">Telefon</Label>
                <Input
                  id="center-phone"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+998 90 000 00 00"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="center-address">Manzil</Label>
              <Input
                id="center-address"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="Shahar, tuman, ko'cha"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="center-fee">O'quvchi to'lovi (so'm)</Label>
                <Input
                  id="center-fee"
                  type="number"
                  min={0}
                  step={10000}
                  value={form.monthlyFee}
                  onChange={(e) => setForm({ ...form, monthlyFee: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="center-subscription">Oylik abonent (so'm)</Label>
                <Input
                  id="center-subscription"
                  type="number"
                  min={0}
                  step={10000}
                  value={form.subscriptionFee}
                  onChange={(e) => setForm({ ...form, subscriptionFee: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="center-notes">Izoh</Label>
              <Textarea
                id="center-notes"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Qo'shimcha ma'lumot"
                rows={2}
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <div className="text-sm font-medium">Faol markaz</div>
                <div className="text-xs text-muted-foreground">
                  Faol bo'lmagan markaz ro'yxatda belgi bilan ko'rsatiladi
                </div>
              </div>
              <Switch
                checked={form.isActive}
                onCheckedChange={(checked) => setForm({ ...form, isActive: checked })}
              />
            </div>

            {!editing && (
              <div className="space-y-3 rounded-lg border border-dashed p-3">
                <div>
                  <div className="text-sm font-medium">Markaz administratori</div>
                  <div className="text-xs text-muted-foreground">
                    Login va parol butun tizim bo'yicha noyob bo'ladi. Bo'sh
                    qoldirilsa, avtomatik yaratiladi va bir marta ko'rsatiladi.
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="admin-first">Admin ismi</Label>
                    <Input
                      id="admin-first"
                      value={form.adminFirstName}
                      onChange={(e) => setForm({ ...form, adminFirstName: e.target.value })}
                      placeholder="Ism"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="admin-last">Admin familiyasi</Label>
                    <Input
                      id="admin-last"
                      value={form.adminLastName}
                      onChange={(e) => setForm({ ...form, adminLastName: e.target.value })}
                      placeholder="Familiya"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="admin-username">Admin logini</Label>
                    <Input
                      id="admin-username"
                      value={form.adminUsername}
                      onChange={(e) => setForm({ ...form, adminUsername: e.target.value })}
                      placeholder="Avtomatik"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="admin-password">Admin paroli</Label>
                    <Input
                      id="admin-password"
                      type="text"
                      value={form.adminPassword}
                      onChange={(e) => setForm({ ...form, adminPassword: e.target.value })}
                      placeholder="Avtomatik (kamida 6 belgi)"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
              Bekor qilish
            </Button>
            <Button onClick={saveCenter} disabled={saving}>
              {saving ? "Saqlanmoqda..." : editing ? "Saqlash" : "Qo'shish"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!credentials} onOpenChange={(open) => !open && setCredentials(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-primary" />
              Administrator kirish ma'lumotlari
            </DialogTitle>
            <DialogDescription>
              {credentials?.centerName} uchun login va parol. Parolni hozir
              nusxalab oling — keyin faqat yangilash mumkin.
            </DialogDescription>
          </DialogHeader>
          {credentials && (
            <div className="space-y-3">
              <div className="space-y-2 rounded-lg border bg-muted/50 p-4 text-sm">
                <div>
                  <span className="text-muted-foreground">Login: </span>
                  <code className="font-mono font-semibold">{credentials.username}</code>
                </div>
                <div>
                  <span className="text-muted-foreground">Parol: </span>
                  <code className="font-mono font-semibold">{credentials.password}</code>
                </div>
              </div>
              <Button className="w-full gap-2" onClick={copyCredentials}>
                <Copy className="h-4 w-4" /> Nusxalash
              </Button>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setCredentials(null)}>
              Yopish
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
