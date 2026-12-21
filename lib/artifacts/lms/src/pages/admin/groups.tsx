import { useState } from "react";
import { useListGroups, useCreateGroup, useUpdateGroup, useListTeachers, useListSubjects, getListGroupsQueryKey } from "@workspace/api-client-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Plus, Edit2, Trash2, Users, Clock, Wifi, MapPin, BookOpen, CheckCircle2, Copy, Check, Eye } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cleanPayload } from "@/lib/form-utils";
import { format, parseISO } from "date-fns";
import { useAuth } from "@/components/auth-provider";

type Credential = {
  studentId: number;
  firstName: string;
  lastName: string;
  username: string;
  password: string;
};

function apiFetch(path: string, opts?: RequestInit) {
  return fetch(`/api${path}`, { credentials: "include", headers: { "Content-Type": "application/json" }, ...opts });
}

const blockerLabels: Record<string, string> = {
  students: "o'quvchi", attendance: "davomat yozuvi", exams: "imtihon", homework: "uy vazifasi", tests: "test", courses: "onlayn kurs",
};

const DAY_OPTIONS = [
  { value: "1", label: "Du" },
  { value: "2", label: "Se" },
  { value: "3", label: "Ch" },
  { value: "4", label: "Pa" },
  { value: "5", label: "Ju" },
  { value: "6", label: "Sh" },
];

const groupSchema = z.object({
  name: z.string().min(1, "Guruh nomi kiritilishi shart"),
  teacherId: z.coerce.number().optional().transform(val => val === 0 ? undefined : val),
  subjectId: z.coerce.number().optional().transform(val => val === 0 ? undefined : val),
  startDate: z.string().min(1, "Boshlanish sanasi kiritilishi shart"),
  endDate: z.string().optional().transform(val => (val === "" || val === undefined ? undefined : val)),
  startTime: z.string().optional().transform(val => val === "" ? undefined : val),
  endTime: z.string().optional().transform(val => val === "" ? undefined : val),
  scheduleDays: z.string().optional().transform(val => val === "" ? undefined : val),
  scheduleType: z.string().optional().transform(val => val === "" ? undefined : val),
});

type GroupFormValues = z.infer<typeof groupSchema>;

const DAY_LABELS: Record<string, string> = { "1": "Du", "2": "Se", "3": "Ch", "4": "Pa", "5": "Ju", "6": "Sh" };

function formatSchedule(group: any): string {
  const parts: string[] = [];
  if (group.scheduleDays) {
    const days = group.scheduleDays.split(",").map((d: string) => DAY_LABELS[d.trim()] ?? d).join(", ");
    parts.push(days);
  }
  if (group.startTime && group.endTime) parts.push(`${group.startTime}–${group.endTime}`);
  else if (group.startDate) {
    try { parts.push(format(parseISO(group.startDate), "dd.MM.yyyy")); } catch { parts.push(group.startDate); }
  }
  return parts.join(" • ") || "—";
}

export default function AdminGroupsPage() {
  const { user } = useAuth();
  const isReceptionist = user?.role === "receptionist";
  const { data: groups, isLoading } = useListGroups();
  const { data: teachers } = useListTeachers();
  const { data: subjects } = useListSubjects();
  const createGroup = useCreateGroup();
  const updateGroup = useUpdateGroup();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [activatingId, setActivatingId] = useState<number | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [credentialsDialog, setCredentialsDialog] = useState<{ groupName: string; credentials: Credential[] } | null>(null);
  const [copiedRow, setCopiedRow] = useState<number | null>(null);
  const [studentsGroupId, setStudentsGroupId] = useState<number | null>(null);

  const { data: groupDetail, isLoading: groupDetailLoading } = useQuery<any>({
    queryKey: ["group-detail", studentsGroupId],
    queryFn: () => apiFetch(`/groups/${studentsGroupId}`).then((r) => r.json()),
    enabled: studentsGroupId !== null,
  });

  const [selectedDays, setSelectedDays] = useState<string[]>([]);
  const [transferDialog, setTransferDialog] = useState<{ id: number; groupName: string; blockers: Record<string, number>; subjectId: number | null } | null>(null);
  const [transferTargetId, setTransferTargetId] = useState("");
  const [transferring, setTransferring] = useState(false);

  const defaultValues: GroupFormValues = {
    name: "",
    startDate: new Date().toISOString().slice(0, 10),
    endDate: "",
    startTime: "",
    endTime: "",
    scheduleDays: "",
    scheduleType: "",
  };

  const form = useForm<GroupFormValues>({
    resolver: zodResolver(groupSchema),
    defaultValues,
  });

  const onSubmit = (values: GroupFormValues) => {
    const payload = cleanPayload({ ...values }) as any;
    if (editingId) {
      updateGroup.mutate({ id: editingId, data: payload }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListGroupsQueryKey() });
          toast({ title: "✅ Guruh yangilandi" });
          setIsCreateOpen(false);
          setEditingId(null);
        },
        onError: (err: any) => {
          toast({ title: "Xatolik", description: err?.data?.error || err?.message || "Yangilab bo'lmadi", variant: "destructive" });
        }
      });
    } else {
      createGroup.mutate({ data: payload }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListGroupsQueryKey() });
          toast({ title: "✅ Guruh yaratildi" });
          setIsCreateOpen(false);
          form.reset(defaultValues);
        },
        onError: (err: any) => {
          toast({ title: "Xatolik", description: err?.data?.error || err?.message || "Qo'shib bo'lmadi", variant: "destructive" });
        }
      });
    }
  };

  const handleEdit = (group: any) => {
    const days = group.scheduleDays ? group.scheduleDays.split(",").map((d: string) => d.trim()) : [];
    setSelectedDays(days);
    form.reset({
      name: group.name,
      teacherId: group.teacherId ?? undefined,
      subjectId: group.subjectId ?? undefined,
      startDate: group.startDate ? group.startDate.substring(0, 10) : "",
      endDate: group.endDate ? group.endDate.substring(0, 10) : "",
      startTime: group.startTime ?? "",
      endTime: group.endTime ?? "",
      scheduleDays: group.scheduleDays ?? "",
      scheduleType: group.scheduleType ?? "",
    });
    setEditingId(group.id);
    setIsCreateOpen(true);
  };

  const toggleDay = (day: string) => {
    const next = selectedDays.includes(day)
      ? selectedDays.filter((d) => d !== day)
      : [...selectedDays, day].sort();
    setSelectedDays(next);
    form.setValue("scheduleDays", next.join(","));
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Bu guruhni chindan ham o'chirmoqchimisiz?")) return;

    const group = groups?.find((g: any) => g.id === id);
    const r = await apiFetch(`/groups/${id}`, { method: "DELETE" });
    if (r.ok) {
      queryClient.invalidateQueries({ queryKey: getListGroupsQueryKey() });
      toast({ title: "Guruh o'chirildi" });
      return;
    }

    let body: any = null;
    try { body = await r.json(); } catch {}

    if (r.status === 409 && body?.blockers) {
      setTransferTargetId("");
      setTransferDialog({
        id,
        groupName: group?.name || "",
        blockers: body.blockers,
        subjectId: body.subjectId ?? group?.subjectId ?? null,
      });
      return;
    }

    toast({ title: "Xatolik", description: body?.error || "O'chirib bo'lmadi", variant: "destructive" });
  };

  const activateGroup = async (id: number) => {
    setActivatingId(id);
    const r = await apiFetch(`/groups/${id}/activate`, { method: "POST" });
    setActivatingId(null);
    if (!r.ok) {
      const body = await r.json().catch(() => ({}));
      toast({ title: "Guruhni faollashtirib bo'lmadi", description: body.error || "Xatolik", variant: "destructive" });
      return;
    }
    const body = await r.json().catch(() => ({}));
    queryClient.invalidateQueries({ queryKey: getListGroupsQueryKey() });
    queryClient.invalidateQueries({ queryKey: ["receptionist-dashboard"] });
    toast({ title: "✅ Guruh faollashtirildi" });
    if (body.credentials?.length) {
      setCredentialsDialog({ groupName: body.name, credentials: body.credentials });
    }
  };

  const copyAll = () => {
    if (!credentialsDialog) return;
    const text = credentialsDialog.credentials
      .map(c => `${c.firstName} ${c.lastName}: login=${c.username}  parol=${c.password}`)
      .join("\n");
    navigator.clipboard.writeText(text).then(() =>
      toast({ title: "Hammasi nusxalandi" })
    );
  };

  const confirmTransferAndDelete = async () => {
    if (!transferDialog || !transferTargetId) return;
    setTransferring(true);
    const r = await apiFetch(`/groups/${transferDialog.id}?transferTo=${transferTargetId}`, { method: "DELETE" });
    setTransferring(false);
    if (r.ok) {
      queryClient.invalidateQueries({ queryKey: getListGroupsQueryKey() });
      toast({ title: "✅ Ma'lumotlar ko'chirildi, guruh o'chirildi" });
      setTransferDialog(null);
      return;
    }
    let body: any = null;
    try { body = await r.json(); } catch {}
    toast({ title: "Xatolik", description: body?.error || "O'chirib bo'lmadi", variant: "destructive" });
  };

  // Other groups teaching the same subject — valid transfer targets.
  const transferOptions = (groups || []).filter(
    (g: any) => g.id !== transferDialog?.id && (!transferDialog?.subjectId || g.subjectId === transferDialog.subjectId)
  );

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-serif font-bold tracking-tight">Guruhlar</h1>
          <p className="text-muted-foreground mt-1">
            {isReceptionist
              ? "Guruhlarni kuzating va 5 nafar o'quvchiga yetganda faollashtiring."
              : "Dars jadvallari va guruhlarni boshqaring."}
          </p>
        </div>
        {!isReceptionist && <Dialog open={isCreateOpen} onOpenChange={(open) => {
          setIsCreateOpen(open);
          if (!open) { setEditingId(null); form.reset(defaultValues); }
        }}>
          <DialogTrigger asChild>
            <Button className="gap-2"><Plus className="h-4 w-4" /> Guruh qo'shish</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editingId ? "Guruhni tahrirlash" : "Yangi guruh"}</DialogTitle>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                {/* Guruh nomi */}
                <FormField control={form.control} name="name" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Guruh nomi</FormLabel>
                    <FormControl><Input {...field} placeholder="Masalan: Matematika-101" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />

                {/* Fan va O'qituvchi */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField control={form.control} name="subjectId" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Fan</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value?.toString() || ""}>
                        <FormControl><SelectTrigger><SelectValue placeholder="Fanini tanlang" /></SelectTrigger></FormControl>
                        <SelectContent>
                          {subjects?.map((s) => <SelectItem key={s.id} value={s.id.toString()}>{s.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="teacherId" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Mas'ul o'qituvchi</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value?.toString() || ""}>
                        <FormControl><SelectTrigger><SelectValue placeholder="O'qituvchini tanlang" /></SelectTrigger></FormControl>
                        <SelectContent>
                          {teachers?.map((t) => <SelectItem key={t.id} value={t.id.toString()}>{t.firstName} {t.lastName}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>

                {/* Boshlanish va tugash sanalari */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField control={form.control} name="startDate" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Boshlanish sanasi <span className="text-destructive">*</span></FormLabel>
                      <FormControl><Input type="date" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="endDate" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Tugash sanasi <span className="text-xs font-normal text-muted-foreground">(ixtiyoriy)</span></FormLabel>
                      <FormControl><Input type="date" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>

                {/* Dars vaqti */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField control={form.control} name="startTime" render={({ field }) => (
                    <FormItem>
                      <FormLabel className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> Dars boshlanishi</FormLabel>
                      <FormControl><Input type="time" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="endTime" render={({ field }) => (
                    <FormItem>
                      <FormLabel className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> Dars tugashi</FormLabel>
                      <FormControl><Input type="time" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>

                {/* Dars kunlari */}
                <div className="space-y-2">
                  <label className="text-sm font-medium leading-none">Dars kunlari</label>
                  <div className="flex gap-2 flex-wrap mt-1">
                    {DAY_OPTIONS.map((day) => (
                      <button
                        key={day.value}
                        type="button"
                        onClick={() => toggleDay(day.value)}
                        className={`w-10 h-10 rounded-full text-sm font-semibold border-2 transition-colors ${
                          selectedDays.includes(day.value)
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-background text-muted-foreground hover:border-primary/50"
                        }`}
                      >
                        {day.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Dars turi */}
                <FormField control={form.control} name="scheduleType" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Dars turi</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value ?? ""}>
                      <FormControl><SelectTrigger><SelectValue placeholder="Turini tanlang" /></SelectTrigger></FormControl>
                      <SelectContent>
                        <SelectItem value="offline"><span className="flex items-center gap-2"><MapPin className="h-3.5 w-3.5" /> Oflayn (sinfda)</span></SelectItem>
                        <SelectItem value="online"><span className="flex items-center gap-2"><Wifi className="h-3.5 w-3.5" /> Onlayn</span></SelectItem>
                        <SelectItem value="hybrid"><span className="flex items-center gap-2"><BookOpen className="h-3.5 w-3.5" /> Aralash</span></SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />

                <DialogFooter>
                  <Button type="submit" disabled={createGroup.isPending || updateGroup.isPending}>Saqlash</Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" />
             Guruhlar
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Guruh nomi</TableHead>
                  <TableHead>Fan</TableHead>
                  <TableHead>O'qituvchi</TableHead>
                  <TableHead>O'quvchilar</TableHead>
                   <TableHead>Holat</TableHead>
                  <TableHead>Jadval</TableHead>
                  <TableHead className="text-right">Amallar</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                 {isLoading ? (
                   <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Yuklanmoqda...</TableCell></TableRow>
                ) : groups?.length === 0 ? (
                   <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Guruhlar topilmadi.</TableCell></TableRow>
                ) : (
                  groups?.map((group) => (
                    <TableRow key={group.id}>
                      <TableCell className="font-bold">{group.name}</TableCell>
                      <TableCell>{group.subjectName || "—"}</TableCell>
                      <TableCell>{group.teacherName || "—"}</TableCell>
                      <TableCell>
                        <span className="bg-primary/10 text-primary px-2 py-1 rounded font-medium text-xs">
                          {group.studentCount} ta o'quvchi
                        </span>
                      </TableCell>
                       <TableCell>
                         {group.active ? (
                           <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-1 text-xs font-medium text-green-700">
                             <CheckCircle2 className="h-3 w-3" /> Faol
                           </span>
                         ) : (
                           <div className="flex flex-col items-start gap-1">
                             <span className="rounded-full bg-amber-100 px-2 py-1 text-xs font-medium text-amber-700">Nofaol</span>
                             <Button
                               size="sm"
                               variant="outline"
                               disabled={activatingId === group.id || group.studentCount === 0}
                               title={group.studentCount === 0 ? "Avval guruhga o'quvchi qo'shing" : undefined}
                               onClick={() => activateGroup(group.id)}
                             >
                               {activatingId === group.id ? "..." : "Faollashtirish"}
                             </Button>
                           </div>
                         )}
                       </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatSchedule(group)}
                      </TableCell>
                       <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                           <Button variant="ghost" size="icon" title="O'quvchilarni ko'rish" onClick={() => setStudentsGroupId(group.id)}>
                             <Eye className="h-4 w-4" />
                           </Button>
                           {!isReceptionist && (
                             <>
                               <Button variant="ghost" size="icon" onClick={() => handleEdit(group)}>
                                 <Edit2 className="h-4 w-4" />
                               </Button>
                               <Button variant="ghost" size="icon" className="text-destructive" onClick={() => handleDelete(group.id)}>
                                 <Trash2 className="h-4 w-4" />
                               </Button>
                             </>
                           )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* ── Credentials dialog (shown after group activation) ── */}
      <Dialog open={!!credentialsDialog} onOpenChange={(open) => { if (!open) setCredentialsDialog(null); }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>✅ "{credentialsDialog?.groupName}" — o'quvchilar login/parollari</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Quyidagi ma'lumotlarni o'quvchilarga bering. Parollarni ular keyinchalik o'zgartirishlari mumkin.
          </p>
          <div className="rounded-md border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ism Familiya</TableHead>
                  <TableHead>Login</TableHead>
                  <TableHead>Parol</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {credentialsDialog?.credentials.map((c) => (
                  <TableRow key={c.studentId}>
                    <TableCell className="font-medium">{c.firstName} {c.lastName}</TableCell>
                    <TableCell className="font-mono text-sm">{c.username}</TableCell>
                    <TableCell className="font-mono text-sm">{c.password}</TableCell>
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          navigator.clipboard.writeText(`login: ${c.username}\nparol: ${c.password}`);
                          setCopiedRow(c.studentId);
                          setTimeout(() => setCopiedRow(null), 1500);
                        }}
                      >
                        {copiedRow === c.studentId
                          ? <Check className="h-4 w-4 text-green-600" />
                          : <Copy className="h-4 w-4" />}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={copyAll}>Hammasini nusxalash</Button>
            <Button onClick={() => setCredentialsDialog(null)}>Yopish</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!transferDialog} onOpenChange={(open) => { if (!open) setTransferDialog(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>"{transferDialog?.groupName}" guruhiga bog'liq ma'lumotlar bor</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="text-sm text-muted-foreground space-y-1">
              <p>Bu guruhga quyidagilar bog'langan:</p>
              <ul className="list-disc list-inside">
                {transferDialog && Object.entries(transferDialog.blockers).map(([k, v]) => (
                  <li key={k}>{v} ta {blockerLabels[k] || k}</li>
                ))}
              </ul>
            </div>
            <div>
              <label className="text-sm font-medium leading-none">Qaysi guruhga ko'chirilsin?</label>
              <p className="text-xs text-muted-foreground mt-0.5 mb-1.5">
                O'quvchilar, testlar, imtihonlar, uy vazifalari, davomat va onlayn kurs — barchasi shu guruhga o'tkaziladi, so'ng joriy guruh o'chiriladi.
              </p>
              <Select value={transferTargetId} onValueChange={setTransferTargetId}>
                <SelectTrigger><SelectValue placeholder="Guruhni tanlang" /></SelectTrigger>
                <SelectContent>
                  {transferOptions.length === 0 ? (
                    <div className="px-3 py-2 text-sm text-muted-foreground">Shu fandan boshqa guruh topilmadi</div>
                  ) : (
                    transferOptions.map((g: any) => (
                      <SelectItem key={g.id} value={String(g.id)}>{g.name}</SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTransferDialog(null)}>Bekor qilish</Button>
            <Button
              variant="destructive"
              disabled={!transferTargetId || transferring}
              onClick={confirmTransferAndDelete}
            >
              {transferring ? "Ko'chirilmoqda..." : "Ko'chirish va o'chirish"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* ── Group students dialog ── */}
      <Dialog open={studentsGroupId !== null} onOpenChange={(open) => { if (!open) setStudentsGroupId(null); }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{groupDetail?.name || "Guruh"} — o'quvchilar</DialogTitle>
          </DialogHeader>
          <div className="rounded-md border max-h-[60vh] overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>O'quvchi</TableHead>
                  <TableHead>Login</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {groupDetailLoading ? (
                  <TableRow><TableCell colSpan={3} className="py-8 text-center text-muted-foreground">Yuklanmoqda...</TableCell></TableRow>
                ) : !groupDetail?.students?.length ? (
                  <TableRow><TableCell colSpan={3} className="py-8 text-center text-muted-foreground">Bu guruhda o'quvchilar yo'q.</TableCell></TableRow>
                ) : (
                  groupDetail.students.map((s: any, i: number) => (
                    <TableRow key={s.id}>
                      <TableCell className="text-muted-foreground">{i + 1}</TableCell>
                      <TableCell className="font-medium">{s.firstName} {s.lastName}</TableCell>
                      <TableCell className="font-mono text-sm">{s.username || "—"}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          <DialogFooter>
            <Button onClick={() => setStudentsGroupId(null)}>Yopish</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}
