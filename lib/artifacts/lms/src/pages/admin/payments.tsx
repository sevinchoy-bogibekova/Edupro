import { useState } from "react";
import { useListPayments, useCreatePayment, useUpdatePayment, useDeletePayment, useListStudents, getListPaymentsQueryKey } from "@workspace/api-client-react";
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
import { Plus, Edit2, Trash2, CreditCard, TrendingUp, CheckCircle2, Clock, AlertCircle, Users, ChevronRight, ShieldOff, CalendarClock } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { formatMonth, paidAmountOf, remainingOf } from "@/lib/payment-utils";

// UZS formatlovchi
function formatUZS(amount: number): string {
  return amount.toLocaleString("uz-UZ").replace(/,/g, " ") + " so'm";
}

const statusLabels: Record<string, { label: string; className: string; icon: any }> = {
  paid:     { label: "To'langan",              className: "bg-green-100 text-green-700 border-green-200",    icon: CheckCircle2 },
  partial:  { label: "Qisman to'langan",       className: "bg-yellow-100 text-yellow-700 border-yellow-200", icon: Clock },
  unpaid:   { label: "To'lanmagan",            className: "bg-red-100 text-red-700 border-red-200",          icon: AlertCircle },
  exempt:   { label: "Bu oyda to'lov shart emas", className: "bg-slate-100 text-slate-700 border-slate-200",    icon: ShieldOff },
  deferred: { label: "1 oy qarzdor qoldi",       className: "bg-blue-100 text-blue-700 border-blue-200",       icon: CalendarClock },
};

const paymentSchema = z.object({
  studentId: z.coerce.number().min(1, "O'quvchi tanlanishi shart"),
  amount: z.coerce.number().min(1000, "Summa kamida 1 000 so'm bo'lishi kerak"),
  paidAmount: z.coerce.number().min(0).optional(),
  status: z.enum(["paid", "unpaid", "partial", "exempt", "deferred"]),
  month: z.string().min(1, "Oy kiritilishi shart"),
  paidDate: z.string().optional(),
}).refine((data) => {
  if (data.status === "partial") {
    return data.paidAmount != null && data.paidAmount > 0 && data.paidAmount < data.amount;
  }
  return true;
}, {
  message: "Qisman to'lovda to'langan summa (0 dan ko'p va jami summadan kam) kiritilishi shart",
  path: ["paidAmount"],
});

type PaymentFormValues = z.infer<typeof paymentSchema>;

export default function AdminPaymentsPage() {
  const { data: payments, isLoading } = useListPayments({});
  const { data: debtors, isLoading: debtorsLoading } = useQuery({
    queryKey: ["payments", "debtors"],
    queryFn: () =>
      fetch("/api/payments/debtors", { credentials: "include" }).then((r) => r.json()),
  });
  const { data: students } = useListStudents({});
  const createPayment = useCreatePayment();
  const updatePayment = useUpdatePayment();
  const deletePayment = useDeletePayment();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<"all" | "debtors">("all");
  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);
  const { data: groupSummary = [] } = useQuery<any[]>({
    queryKey: ["payments", "group-summary"],
    queryFn: () => fetch("/api/payments/group-summary", { credentials: "include" }).then((r) => r.json()),
  });
  const { data: studentHistory = [] } = useQuery<any[]>({
    queryKey: ["payments", "student-history", selectedStudentId],
    queryFn: () => fetch(`/api/payments?studentId=${selectedStudentId}`, { credentials: "include" }).then((r) => r.json()),
    enabled: selectedStudentId !== null,
  });
  const { data: groupHistory = [], isLoading: groupHistoryLoading } = useQuery<any[]>({
    queryKey: ["payments", "group-history", selectedGroupId],
    queryFn: () => fetch(`/api/payments?groupId=${selectedGroupId}`, { credentials: "include" }).then((r) => r.json()),
    enabled: selectedGroupId !== null,
  });
  const selectedGroup = groupSummary.find((group: any) => group.groupId === selectedGroupId);
  const selectedDebtor = debtors?.find((d: any) => d.studentId === selectedStudentId);

  const defaultValues: PaymentFormValues = {
    studentId: 0,
    amount: 500000,
    paidAmount: undefined,
    status: "unpaid",
    month: format(new Date(), "yyyy-MM"),
    paidDate: "",
  };

  const form = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentSchema),
    defaultValues,
  });

  const watchStatus = form.watch("status");

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: getListPaymentsQueryKey() });
    queryClient.invalidateQueries({ queryKey: ["payments", "debtors"] });
    queryClient.invalidateQueries({ queryKey: ["payments", "group-summary"] });
    queryClient.invalidateQueries({ queryKey: ["payments", "student-history"] });
    queryClient.invalidateQueries({ queryKey: ["payments", "group-history"] });
    queryClient.invalidateQueries({ queryKey: ["receptionist-dashboard"] });
  };

  const onSubmit = (values: PaymentFormValues) => {
    // paidDate bo'sh bo'lsa undefined, paidAmount faqat partial uchun
    const cleanedData = {
      amount: values.amount,
      status: values.status,
      month: values.month,
      paidDate: values.paidDate && values.paidDate.trim() !== "" ? values.paidDate : undefined,
      paidAmount: values.status === "partial" ? values.paidAmount : undefined,
    };
    if (editingId) {
      updatePayment.mutate({ id: editingId, data: cleanedData }, {
        onSuccess: () => {
          invalidate();
          toast({ title: "✅ To'lov yozuvi yangilandi" });
          setIsCreateOpen(false);
          setEditingId(null);
        },
        onError: (err: any) => {
          toast({ title: "Xatolik", description: err?.data?.error || err?.message || "Yangilab bo'lmadi", variant: "destructive" });
        },
      });
    } else {
      const createData = { ...cleanedData, studentId: values.studentId };
      createPayment.mutate({ data: createData as any }, {
        onSuccess: () => {
          invalidate();
          toast({ title: "✅ To'lov yozuvi yaratildi" });
          setIsCreateOpen(false);
          form.reset(defaultValues);
        },
        onError: (err: any) => {
          toast({ title: "Xatolik", description: err?.data?.error || err?.message || "Qo'shib bo'lmadi", variant: "destructive" });
        },
      });
    }
  };

  const handleEdit = (payment: any) => {
    form.reset({
      studentId: payment.studentId,
      amount: payment.amount,
      paidAmount: payment.paidAmount ?? undefined,
      status: payment.status as "paid" | "unpaid" | "partial" | "exempt" | "deferred",
      month: payment.month,
      paidDate: payment.paidDate ? payment.paidDate.substring(0, 10) : "",
    });
    setEditingId(payment.id);
    setIsCreateOpen(true);
  };

  const handleDelete = (id: number) => {
    if (confirm("Bu to'lov yozuvini o'chirishni tasdiqlaysizmi?")) {
      deletePayment.mutate({ id }, {
        onSuccess: () => {
          invalidate();
          toast({ title: "To'lov yozuvi o'chirildi" });
        },
        onError: (err: any) => {
          toast({ title: "Xatolik", description: err?.data?.error || err?.message || "O'chirib bo'lmadi", variant: "destructive" });
        },
      });
    }
  };

  // Statistika — to'langan summa har bir yozuvning haqiqiy to'langan qismidan
  const totalPaid = payments?.reduce((s, p) => s + paidAmountOf(p as any), 0) ?? 0;
  const totalDebt = payments?.reduce((s, p) => (
    ["paid", "exempt", "deferred"].includes(p.status) ? s : s + remainingOf(p as any)
  ), 0) ?? 0;
  const debtorCount = debtors?.length ?? 0;

  const PaymentDialog = (
    <Dialog open={isCreateOpen} onOpenChange={(open) => {
      setIsCreateOpen(open);
      if (!open) { setEditingId(null); form.reset(defaultValues); }
    }}>
      <DialogTrigger asChild>
        <Button className="gap-2"><Plus className="h-4 w-4" /> To'lov qo'shish</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editingId ? "To'lovni tahrirlash" : "Yangi to'lov"}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField control={form.control} name="studentId" render={({ field }) => (
              <FormItem>
                <FormLabel>O'quvchi</FormLabel>
                <Select onValueChange={field.onChange} value={field.value?.toString() || ""}>
                  <FormControl><SelectTrigger><SelectValue placeholder="O'quvchini tanlang" /></SelectTrigger></FormControl>
                  <SelectContent>
                    {students?.map((s) => (
                      <SelectItem key={s.id} value={s.id.toString()}>
                        {s.firstName} {s.lastName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}/>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField control={form.control} name="amount" render={({ field }) => (
                <FormItem>
                  <FormLabel>Jami summa (so'm)</FormLabel>
                  <FormControl>
                    <Input type="number" step="1000" placeholder="500000" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}/>
              <FormField control={form.control} name="status" render={({ field }) => (
                <FormItem>
                  <FormLabel>Holati</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl><SelectTrigger><SelectValue placeholder="Holatini tanlang" /></SelectTrigger></FormControl>
                    <SelectContent>
                      <SelectItem value="paid">✅ To'langan</SelectItem>
                      <SelectItem value="partial">🟡 Qisman to'langan</SelectItem>
                      <SelectItem value="unpaid">❌ To'lanmagan</SelectItem>
                      <SelectItem value="exempt">🚫 Bu oyda to'lov qilishi shart emas</SelectItem>
                      <SelectItem value="deferred">⏳ 1 oy qarzdor qoldi (keyingi oyga)</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}/>
            </div>
            {watchStatus === "partial" && (
              <FormField control={form.control} name="paidAmount" render={({ field }) => (
                <FormItem>
                  <FormLabel>To'langan summa (so'm)</FormLabel>
                  <FormControl>
                    <Input type="number" step="1000" placeholder="250000" {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}/>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField control={form.control} name="month" render={({ field }) => (
                <FormItem>
                  <FormLabel>To'lov oyi</FormLabel>
                  <FormControl><Input type="month" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )}/>
              <FormField control={form.control} name="paidDate" render={({ field }) => (
                <FormItem>
                  <FormLabel>To'langan sana</FormLabel>
                  <FormControl><Input type="date" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )}/>
            </div>
            <DialogFooter>
              <Button type="submit" disabled={createPayment.isPending || updatePayment.isPending}>
                Saqlash
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-serif font-bold tracking-tight">To'lovlar</h1>
          <p className="text-muted-foreground mt-1">O'quvchilar to'lovlarini boshqaring.</p>
        </div>
        {PaymentDialog}
      </div>

      {/* Statistika kartalari */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="border-0 shadow-sm bg-gradient-to-br from-green-50 to-emerald-50">
          <CardContent className="pt-5 pb-5 flex items-center gap-4">
            <div className="h-10 w-10 rounded-full bg-green-100 flex items-center justify-center flex-shrink-0">
              <CheckCircle2 className="h-5 w-5 text-green-600" />
            </div>
            <div>
              <div className="text-xl font-bold text-green-700">{formatUZS(totalPaid)}</div>
              <div className="text-sm text-green-600">To'langan</div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-0 shadow-sm bg-gradient-to-br from-red-50 to-rose-50">
          <CardContent className="pt-5 pb-5 flex items-center gap-4">
            <div className="h-10 w-10 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0">
              <AlertCircle className="h-5 w-5 text-red-600" />
            </div>
            <div>
              <div className="text-xl font-bold text-red-700">{formatUZS(totalDebt)}</div>
              <div className="text-sm text-red-600">Umumiy qarz</div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-0 shadow-sm bg-gradient-to-br from-orange-50 to-amber-50">
          <CardContent className="pt-5 pb-5 flex items-center gap-4">
            <div className="h-10 w-10 rounded-full bg-orange-100 flex items-center justify-center flex-shrink-0">
              <Users className="h-5 w-5 text-orange-600" />
            </div>
            <div>
              <div className="text-xl font-bold text-orange-700">{debtorCount}</div>
              <div className="text-sm text-orange-600">Qarzdorlar soni</div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tablar */}
      <div className="flex gap-1 border-b">
        <button
          onClick={() => setActiveTab("all")}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
            activeTab === "all"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Barcha to'lovlar
        </button>
        <button
          onClick={() => setActiveTab("debtors")}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors flex items-center gap-1.5 ${
            activeTab === "debtors"
              ? "border-red-500 text-red-600"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Qarzdorlar ro'yxati
          {debtorCount > 0 && (
            <span className="inline-flex items-center justify-center h-5 min-w-5 px-1.5 text-xs font-bold rounded-full bg-red-100 text-red-700">
              {debtorCount}
            </span>
          )}
        </button>
      </div>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Users className="h-5 w-5 text-primary" /> Guruhlar bo'yicha to'lovlar</CardTitle></CardHeader>
        <CardContent>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {groupSummary.map((group: any) => (
              <button
                key={group.groupId}
                type="button"
                onClick={() => setSelectedGroupId(group.groupId)}
                className="w-full rounded-lg border p-4 text-left transition-colors hover:border-primary/50 hover:bg-primary/5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div><div className="font-semibold">{group.groupName}</div><div className="mt-1 text-xs text-muted-foreground">{group.studentCount} ta o'quvchi</div></div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </div>
                <div className="mt-3 flex justify-between text-sm"><span>To'lov qilgan</span><b className="text-green-600">{group.paidStudents} ta</b></div>
                <div className="mt-1 flex justify-between text-sm"><span>Qarzdor</span><b className="text-red-600">{group.debtorStudents ?? 0} ta</b></div>
                <div className="mt-1 flex justify-between text-sm"><span>To'lov yozuvlari</span><b>{group.paymentCount} ta</b></div>
                <div className="mt-3 text-xs font-medium text-primary">Batafsil ko'rish</div>
              </button>
            ))}
          </div>
          {!groupSummary.length && <p className="text-sm text-muted-foreground">Guruhlar bo'yicha to'lov ma'lumoti yo'q.</p>}
        </CardContent>
      </Card>

      {activeTab === "all" ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-primary" />
              To'lovlar ro'yxati
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>O'quvchi</TableHead>
                     <TableHead>Guruh</TableHead>
                    <TableHead>Oy</TableHead>
                    <TableHead>Jami summa</TableHead>
                    <TableHead>Holati</TableHead>
                    <TableHead>To'lov tafsiloti</TableHead>
                    <TableHead>To'langan sana</TableHead>
                    <TableHead className="text-right">Amallar</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                     <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">Yuklanmoqda...</TableCell></TableRow>
                  ) : payments?.length === 0 ? (
                     <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">To'lovlar topilmadi.</TableCell></TableRow>
                  ) : (
                    payments?.map((payment) => {
                      const s = statusLabels[payment.status] || statusLabels.unpaid;
                      const Icon = s.icon;
                      const paidAmt = paidAmountOf(payment as any);
                      const remaining = remainingOf(payment as any);
                      const nonDebt = ["exempt", "deferred"].includes(payment.status);
                      return (
                        <TableRow key={payment.id}>
                           <TableCell className="font-medium">
                             <button className="text-left text-primary hover:underline" onClick={() => setSelectedStudentId(payment.studentId)}>{payment.studentName}</button>
                           </TableCell>
                           <TableCell className="text-sm">{(payment as any).groupName || "—"}</TableCell>
                          <TableCell className="text-muted-foreground">{formatMonth(payment.month)}</TableCell>
                          <TableCell className="font-bold text-primary">{formatUZS(payment.amount)}</TableCell>
                          <TableCell>
                            <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border ${s.className}`}>
                              <Icon className="h-3 w-3" />
                              {s.label}
                            </span>
                          </TableCell>
                          <TableCell className="text-sm">
                            {paidAmt > 0 && (
                              <div className="text-green-600 font-medium">✓ {formatUZS(paidAmt)}</div>
                            )}
                            {remaining > 0 && !nonDebt && (
                              <div className={paidAmt > 0 ? "text-red-500" : "text-muted-foreground"}>
                                {paidAmt > 0 ? "– " : ""}{formatUZS(remaining)}
                              </div>
                            )}
                            {nonDebt && (
                              <span className="text-muted-foreground">
                                {payment.status === "exempt" ? "To'lov talab qilinmaydi" : "1 oy qarzdor qoldi"}
                              </span>
                            )}
                            {paidAmt === 0 && remaining === 0 && !nonDebt && (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {payment.paidDate ? format(new Date(payment.paidDate), "dd.MM.yyyy") : "—"}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-2">
                              <Button variant="ghost" size="icon" onClick={() => handleEdit(payment)}>
                                <Edit2 className="h-4 w-4" />
                              </Button>
                              <Button variant="ghost" size="icon" className="text-destructive" onClick={() => handleDelete(payment.id)}>
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-red-600">
              <AlertCircle className="h-5 w-5" />
              Qarzdorlar ro'yxati
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>O'quvchi</TableHead>
                    <TableHead>Guruh</TableHead>
                    <TableHead>Qarzdor oylar</TableHead>
                    <TableHead>Jami summa</TableHead>
                    <TableHead>To'langan</TableHead>
                    <TableHead>Qolgan qarz</TableHead>
                    <TableHead>Holati</TableHead>
                    <TableHead className="text-right">Amallar</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {debtorsLoading ? (
                    <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">Yuklanmoqda...</TableCell></TableRow>
                  ) : !debtors || debtors.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-10">
                        <div className="flex flex-col items-center gap-2 text-muted-foreground">
                          <CheckCircle2 className="h-8 w-8 text-green-500" />
                          <span className="font-medium text-green-600">Barcha to'lovlar amalga oshirilgan!</span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    debtors.map((debtor: any) => {
                      const s = statusLabels[debtor.status] || statusLabels.unpaid;
                      const Icon = s.icon;
                      return (
                        <TableRow key={debtor.studentId} className="hover:bg-red-50/50">
                          <TableCell className="font-medium">
                            <button
                              className="text-left text-primary hover:underline"
                              onClick={() => setSelectedStudentId(debtor.studentId)}
                            >
                              {debtor.studentName}
                            </button>
                          </TableCell>
                          <TableCell className="text-sm">{debtor.groupName || "—"}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {debtor.months?.map((m: any) => formatMonth(m.month)).join(", ") || "—"}
                          </TableCell>
                          <TableCell className="font-bold">{formatUZS(debtor.amount ?? 0)}</TableCell>
                          <TableCell className="text-green-600 font-medium">
                            {debtor.paidAmount ? formatUZS(debtor.paidAmount) : "—"}
                          </TableCell>
                          <TableCell className="font-bold text-red-600">
                            {formatUZS(debtor.debt ?? debtor.remaining ?? 0)}
                          </TableCell>
                          <TableCell>
                            <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border ${s.className}`}>
                              <Icon className="h-3 w-3" />
                              {s.label}
                            </span>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button variant="ghost" size="icon" title="Batafsil" onClick={() => setSelectedStudentId(debtor.studentId)}>
                              <ChevronRight className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      <Dialog open={selectedStudentId !== null} onOpenChange={(open) => !open && setSelectedStudentId(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {selectedDebtor?.studentName || "O'quvchi"} — to'lovlar tarixi
            </DialogTitle>
            {selectedDebtor?.groupName && (
              <p className="text-sm text-muted-foreground">Guruh: {selectedDebtor.groupName}</p>
            )}
          </DialogHeader>
          <div className="rounded-md border">
            <Table>
              <TableHeader><TableRow><TableHead>Oy</TableHead><TableHead>Guruh</TableHead><TableHead>Holati</TableHead><TableHead>To'langan sana</TableHead><TableHead>Summa</TableHead></TableRow></TableHeader>
              <TableBody>
                {studentHistory.length ? studentHistory.map((payment: any) => (
                  <TableRow key={payment.id}>
                    <TableCell>{formatMonth(payment.month)}</TableCell>
                    <TableCell>{payment.groupName || "—"}</TableCell>
                    <TableCell>{statusLabels[payment.status]?.label || payment.status}</TableCell>
                    <TableCell>{payment.paidDate ? format(new Date(payment.paidDate), "dd.MM.yyyy") : "—"}</TableCell>
                    <TableCell>{formatUZS(paidAmountOf(payment))}</TableCell>
                  </TableRow>
                )) : <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">To'lov tarixi topilmadi.</TableCell></TableRow>}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={selectedGroupId !== null} onOpenChange={(open) => !open && setSelectedGroupId(null)}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{selectedGroup?.groupName || "Guruh"} — to'lovlar tafsiloti</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-lg bg-muted/50 p-3"><div className="text-xs text-muted-foreground">O'quvchilar</div><div className="text-xl font-bold">{selectedGroup?.studentCount ?? 0} ta</div></div>
            <div className="rounded-lg bg-green-50 p-3"><div className="text-xs text-green-700">To'lov qilgan</div><div className="text-xl font-bold text-green-700">{selectedGroup?.paidStudents ?? 0} ta</div></div>
            <div className="rounded-lg bg-primary/5 p-3"><div className="text-xs text-muted-foreground">To'lov yozuvlari</div><div className="text-xl font-bold">{selectedGroup?.paymentCount ?? 0} ta</div></div>
          </div>
          <div className="max-h-[50vh] overflow-auto rounded-md border">
            <Table>
              <TableHeader><TableRow><TableHead>O'quvchi</TableHead><TableHead>Oy</TableHead><TableHead>Holati</TableHead><TableHead>To'langan summa</TableHead><TableHead>Sana</TableHead></TableRow></TableHeader>
              <TableBody>
                {groupHistoryLoading ? (
                  <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">Yuklanmoqda...</TableCell></TableRow>
                ) : groupHistory.length ? groupHistory.map((payment: any) => (
                  <TableRow key={payment.id}>
                    <TableCell><button className="text-left font-medium text-primary hover:underline" onClick={() => { setSelectedGroupId(null); setSelectedStudentId(payment.studentId); }}>{payment.studentName}</button></TableCell>
                    <TableCell>{formatMonth(payment.month)}</TableCell>
                    <TableCell>{statusLabels[payment.status]?.label || payment.status}</TableCell>
                    <TableCell>{formatUZS(paidAmountOf(payment))}</TableCell>
                    <TableCell>{payment.paidDate ? format(new Date(payment.paidDate), "dd.MM.yyyy") : "—"}</TableCell>
                  </TableRow>
                )) : (
                  <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">Bu guruhda to'lov yozuvlari topilmadi.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
