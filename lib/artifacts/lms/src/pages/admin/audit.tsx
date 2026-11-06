import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { History, Search, RefreshCw, Pencil, Trash2, Plus, ShieldCheck } from "lucide-react";
import { format } from "date-fns";

type AuditLog = {
  id: number;
  userId: number | null;
  userName: string | null;
  role: string | null;
  action: string;
  details: string | null;
  ipAddress: string | null;
  createdAt: string;
};

const ACTION_LABELS: Record<string, string> = {
  login: "Tizimga kirish",
  create_payment: "To'lov qo'shildi",
  update_payment: "To'lov tahrirlandi",
  delete_payment: "To'lov o'chirildi",
  create_student: "O'quvchi qo'shildi",
  update_student: "O'quvchi tahrirlandi",
  delete_student: "O'quvchi o'chirildi",
  import_students: "O'quvchilar import qilindi",
  create_group: "Guruh qo'shildi",
  update_group: "Guruh tahrirlandi",
  delete_group: "Guruh o'chirildi",
  activate_group: "Guruh faollashtirildi",
  create_test: "Test qo'shildi",
  update_test: "Test tahrirlandi",
  delete_test: "Test o'chirildi",
  import_test_questions: "Test savollari import qilindi",
  submit_test: "Test topshirildi",
  update_profile: "Profil tahrirlandi",
  change_password: "Parol o'zgartirildi",
};

const roleLabels: Record<string, string> = {
  admin: "Administrator",
  teacher: "O'qituvchi",
  student: "O'quvchi",
  parent: "Ota-ona",
  receptionist: "Qabulxona",
};

function actionIcon(action: string) {
  if (action.startsWith("delete")) return Trash2;
  if (action.startsWith("create") || action.startsWith("import") || action === "login") return Plus;
  if (action.startsWith("update") || action.startsWith("activate")) return Pencil;
  return ShieldCheck;
}

export default function AdminAuditPage() {
  const [search, setSearch] = useState("");
  const [action, setAction] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const { data: logs = [], isLoading, isFetching, refetch } = useQuery<AuditLog[]>({
    queryKey: ["audit-logs", search, action, from, to],
    queryFn: () => {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (action !== "all") params.set("action", action);
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      return fetch(`/api/audit-logs?${params.toString()}`, { credentials: "include" }).then((r) => r.json());
    },
  });

  const actions = useMemo(() => {
    const set = new Set<string>(Object.keys(ACTION_LABELS));
    logs.forEach((l) => set.add(l.action));
    return Array.from(set).sort();
  }, [logs]);

  const summary = useMemo(() => ({
    total: logs.length,
    edits: logs.filter((l) => l.action.startsWith("update") || l.action.startsWith("activate")).length,
    deletes: logs.filter((l) => l.action.startsWith("delete")).length,
    creates: logs.filter((l) => l.action.startsWith("create") || l.action.startsWith("import")).length,
  }), [logs]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-3xl font-serif font-bold tracking-tight">Amallar tarixi</h1>
          <p className="text-muted-foreground mt-1">
            Tizimda bajarilgan qo'shish, tahrirlash va o'chirish amallari.
          </p>
        </div>
        <Button variant="outline" className="gap-2" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
          Yangilash
        </Button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: "Jami amallar", value: summary.total, cls: "text-primary" },
          { label: "Tahrirlash", value: summary.edits, cls: "text-amber-600" },
          { label: "O'chirish", value: summary.deletes, cls: "text-red-600" },
          { label: "Qo'shish", value: summary.creates, cls: "text-emerald-600" },
        ].map((s) => (
          <Card key={s.label}>
            <CardContent className="pt-4 pb-4">
              <div className={`text-2xl font-bold ${s.cls}`}>{s.value}</div>
              <div className="text-xs text-muted-foreground mt-0.5">{s.label}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="h-5 w-5 text-primary" /> Filtrlar
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 md:grid-cols-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tafsilot bo'yicha qidirish..."
                className="pl-9"
              />
            </div>
            <Select value={action} onValueChange={setAction}>
              <SelectTrigger><SelectValue placeholder="Amal turi" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Barcha amallar</SelectItem>
                {actions.map((a) => (
                  <SelectItem key={a} value={a}>{ACTION_LABELS[a] || a}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} title="Boshlanish sanasi" />
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} title="Tugash sanasi" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="h-5 w-5 text-primary" /> Amallar ro'yxati
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Vaqt</TableHead>
                  <TableHead>Foydalanuvchi</TableHead>
                  <TableHead>Rol</TableHead>
                  <TableHead>Amal</TableHead>
                  <TableHead>Tafsilot</TableHead>
                  <TableHead>IP</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={6} className="py-8 text-center text-muted-foreground">Yuklanmoqda...</TableCell></TableRow>
                ) : logs.length === 0 ? (
                  <TableRow><TableCell colSpan={6} className="py-10 text-center text-muted-foreground">Amallar topilmadi.</TableCell></TableRow>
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
                          <span className="inline-flex items-center gap-1.5 text-sm">
                            <Icon className="h-3.5 w-3.5 text-primary" />
                            {ACTION_LABELS[log.action] || log.action}
                          </span>
                        </TableCell>
                        <TableCell className="text-sm max-w-[420px]">{log.details || "—"}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{log.ipAddress || "—"}</TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
