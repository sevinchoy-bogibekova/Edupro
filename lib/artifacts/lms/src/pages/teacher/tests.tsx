import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  useListTests, useCreateTest, useDeleteTest, useListGroups, useListSubjects, getListTestsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth-provider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import * as z from "zod";
import { Plus, Trash2, CheckSquare, HelpCircle, Sparkles, Loader2, RotateCcw, Edit2, Upload, Printer } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { Badge } from "@/components/ui/badge";

function apiFetch(path: string, opts?: RequestInit) {
  return fetch(`/api${path}`, { credentials: "include", headers: { "Content-Type": "application/json" }, ...opts });
}

async function printTest(testId: number, title: string) {
  const res = await apiFetch(`/tests/${testId}`);
  if (!res.ok) return;
  const test = await res.json();
  const questions = Array.isArray(test.questions) ? test.questions : [];
  const letters = ["A", "B", "C", "D"];
  const html = `<!doctype html><html><head><meta charset="utf-8" /><title>${title}</title>
    <style>
      body { font-family: Arial, sans-serif; padding: 24px; color: #111; }
      h1 { font-size: 20px; margin-bottom: 4px; }
      .meta { color: #555; font-size: 13px; margin-bottom: 18px; }
      .q { margin-bottom: 14px; page-break-inside: avoid; }
      .q p { margin: 0 0 4px; font-weight: 600; }
      .opt { margin-left: 18px; font-size: 13px; }
      .name { margin-bottom: 16px; font-size: 13px; }
      @media print { body { padding: 0; } }
    </style></head><body>
    <h1>${title}</h1>
    <div class="meta">Guruh: ${test.groupName || "Barcha guruhlar"} • Fan: ${test.subjectName || "—"} • Muallif: ${test.authorName || test.teacherName || "—"} • Savollar: ${questions.length} ta</div>
    <div class="name">F.I.SH: _______________________________ &nbsp;&nbsp; Sana: ____________</div>
    ${questions.map((q: any, i: number) => `
      <div class="q"><p>${i + 1}. ${q.question}</p>
      ${(q.options || []).map((o: string, oi: number) => `<div class="opt">${letters[oi] || ""}) ${o}</div>`).join("")}</div>`).join("")}
    </body></html>`;
  const win = window.open("", "_blank", "width=800,height=900");
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 250);
}

const questionSchema = z.object({
  question: z.string().min(1, "Savol kiritilishi shart"),
  options: z.tuple([
    z.string().min(1, "A variant"), z.string().min(1, "B variant"),
    z.string().min(1, "C variant"), z.string().min(1, "D variant"),
  ]),
  correctIndex: z.number().min(0).max(3),
});

const testSchema = z.object({
  title: z.string().min(1, "Test nomi kiritilishi shart"),
  groupId: z.coerce.number().min(1, "Guruh tanlanishi shart"),
  subjectId: z.coerce.number().min(1, "Fan tanlanishi shart"),
  questions: z.array(questionSchema).min(1, "Kamida 1 ta savol kerak"),
});

// ─── AI Generation Tab ─────────────────────────────────────────────
function AiTab({ subjects, teacherId, onCreated }: any) {
  const { toast } = useToast();
  const [title, setTitle] = useState("");
  const [topics, setTopics] = useState("");
  const [questionCount, setQuestionCount] = useState("10");
  const [subjectId, setSubjectId] = useState("");
  const [generating, setGenerating] = useState(false);
  const [generatedQuestions, setGeneratedQuestions] = useState<any[] | null>(null);
  const [genSource, setGenSource] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const generate = async () => {
    if (!title.trim() || !topics.trim()) {
      toast({ title: "Test nomi va mavzularni kiriting", variant: "destructive" }); return;
    }
    setGenerating(true);
    try {
      const r = await apiFetch("/tests/generate-ai", {
        method: "POST",
        body: JSON.stringify({ title: title.trim(), topics: topics.trim(), questionCount: parseInt(questionCount) }),
      });
      if (!r.ok) { const e = await r.json(); throw new Error(e.error || "Xatolik"); }
      const data = await r.json();
      setGeneratedQuestions(data.questions || []);
      setGenSource(data.source || null);
      if (data.source === "local") {
        toast({
          title: `✅ ${data.questions?.length} ta savol tayyor`,
          description: "AI kaliti ishlamadi — zaxira generator ishlatildi. Savollarni tekshirib, tahrirlashingiz mumkin.",
        });
      } else {
        toast({ title: `✅ ${data.questions?.length} ta savol yaratildi!` });
      }
    } catch (err: any) {
      toast({ title: err.message || "AI xatolik yuz berdi", variant: "destructive" });
    }
    setGenerating(false);
  };

  const save = async () => {
    if (!generatedQuestions?.length) return;
    if (!subjectId) { toast({ title: "Fanni tanlang", variant: "destructive" }); return; }
    if (!teacherId) { toast({ title: "O'qituvchi profili topilmadi", variant: "destructive" }); return; }
    setSaving(true);
    try {
      // Guruh yuborilmaydi — test barcha guruhlarga ko'rinadi.
      const r = await apiFetch("/tests", {
        method: "POST",
        body: JSON.stringify({ title: title.trim(), subjectId: parseInt(subjectId), teacherId, questions: generatedQuestions }),
      });
      if (!r.ok) throw new Error();
      toast({ title: "✅ Test saqlandi!", description: "Test barcha guruhlarga ko'rinadi." });
      setTitle(""); setTopics(""); setGeneratedQuestions(null); setGenSource(null); setSubjectId("");
      onCreated();
    } catch { toast({ title: "Saqlashda xatolik", variant: "destructive" }); }
    setSaving(false);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-primary/20 bg-gradient-to-br from-primary/5 to-transparent p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-primary" />
          <h3 className="font-semibold">Sun'iy intellekt yordamida test yaratish</h3>
        </div>
        <div className="grid gap-4">
          <div>
            <Label>Test sarlavhasi *</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1" placeholder="Masalan: Algebra — 1-bob yakuniy test" />
          </div>
          <div>
            <Label>Mavzular *</Label>
            <Textarea value={topics} onChange={(e) => setTopics(e.target.value)} className="mt-1 min-h-[80px]"
              placeholder="Masalan: Kvadrat tenglamalar, tengsizliklar, grafik usullari" />
          </div>
          <div>
            <Label>Savollar soni (1–20)</Label>
            <div className="flex gap-2 mt-1">
              <Input
                type="number"
                min={1}
                max={20}
                value={questionCount}
                onChange={(e) => {
                  const v = Math.min(20, Math.max(1, parseInt(e.target.value) || 1));
                  setQuestionCount(String(v));
                }}
                className="w-24"
              />
              <Select value={questionCount} onValueChange={setQuestionCount}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {[1, 5, 10, 15, 20].map((n) => (
                    <SelectItem key={n} value={String(n)}>{n} ta</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
        <Button onClick={generate} disabled={generating} className="gap-2">
          {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {generating ? "Yaratilmoqda..." : "AI bilan test yaratish"}
        </Button>
      </div>

      {generatedQuestions && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="font-semibold">{generatedQuestions.length} ta savol yaratildi</h3>
              {genSource === "local" && (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
                  Zaxira generator
                </span>
              )}
            </div>
            <Button variant="outline" size="sm" onClick={generate} disabled={generating} className="gap-1.5">
              <RotateCcw className="h-3.5 w-3.5" /> Qayta yaratish
            </Button>
          </div>
          {genSource === "local" && (
            <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Gemini kaliti ishlamadi. Savollar oddiy zaxira generator bilan tuzildi —
              ularni tekshirib, kerak bo'lsa tahrirlang. Sifatli AI savollari uchun
              sayt egasi «AI sozlamalari» bo'limida yangi kalit kiritishi mumkin.
            </p>
          )}
          <div className="max-h-72 overflow-y-auto space-y-2 rounded-lg border p-3">
            {generatedQuestions.map((q, i) => (
              <div key={i} className="rounded-lg border bg-muted/30 p-3 text-sm">
                <p className="font-medium"><span className="text-primary font-bold">{i + 1}.</span> {q.question}</p>
                <div className="mt-2 grid grid-cols-2 gap-1">
                  {(q.options ?? []).map((opt: string, oi: number) => (
                    <p key={oi} className={`text-xs px-2 py-0.5 rounded ${oi === q.correctIndex ? "bg-green-100 text-green-700 font-medium" : "text-muted-foreground"}`}>
                      {["A", "B", "C", "D"][oi]}. {opt}
                    </p>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="border-t pt-4">
            <Label>Fan *</Label>
            <Select value={subjectId} onValueChange={setSubjectId}>
              <SelectTrigger className="mt-1"><SelectValue placeholder="Fan tanlang" /></SelectTrigger>
              <SelectContent>{subjects?.map((s: any) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}</SelectContent>
            </Select>
            <p className="mt-1 text-xs text-muted-foreground">
              Test barcha guruhlarga ko'rinadi va barcha o'quvchilar ishlay oladi.
            </p>
          </div>
          <Button onClick={save} disabled={saving} className="w-full gap-2">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckSquare className="h-4 w-4" />}
            {saving ? "Saqlanmoqda..." : "Testni saqlash"}
          </Button>
        </div>
      )}
    </div>
  );
}

// ─── Manual Tab ─────────────────────────────────────────────────────
function ManualTab({ groups, subjects, teacherId, onCreated }: any) {
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [importing, setImporting] = useState(false);

  const form = useForm<z.infer<typeof testSchema>>({
    resolver: zodResolver(testSchema),
    defaultValues: { title: "", groupId: 0, subjectId: 0, questions: [{ question: "", options: ["", "", "", ""], correctIndex: 0 }] },
  });
  const { fields, append, remove, replace } = useFieldArray({ control: form.control, name: "questions" });

  const importFile = async (file: File) => {
    setImporting(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const formTitle = form.getValues("title");
      const formSubjectId = form.getValues("subjectId");
      if (formTitle?.trim()) fd.append("title", formTitle.trim());
      if (formSubjectId) fd.append("subjectId", String(formSubjectId));
      const r = await fetch("/api/tests/import-questions", { method: "POST", credentials: "include", body: fd });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data?.error || "Faylni o'qib bo'lmadi");
      if (data.questions?.length) {
        replace(data.questions);
        const desc = data.warnings?.length
          ? data.warnings[0]
          : data.source === "ai"
            ? "AI savollarni o'qidi va to'g'ri javoblarni aniqladi."
            : undefined;
        toast({ title: `✅ ${data.questions.length} ta savol fayldan yuklandi`, description: desc });
      }
    } catch (err: any) {
      toast({ title: "Xatolik", description: err?.message || "Import xatoligi", variant: "destructive" });
    }
    setImporting(false);
  };

  const onSubmit = async (values: z.infer<typeof testSchema>) => {
    try {
      const payload: any = { title: values.title, groupId: values.groupId, subjectId: values.subjectId, questions: values.questions };
      if (teacherId) payload.teacherId = teacherId;
      const r = await apiFetch("/tests", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (!r.ok) {
        const err = await r.json().catch(() => ({}));
        throw new Error(err?.error || "Xatolik yuz berdi");
      }
      toast({ title: "✅ Test muvaffaqiyatli yaratildi" });
      setIsOpen(false);
      form.reset({ title: "", groupId: 0, subjectId: 0, questions: [{ question: "", options: ["", "", "", ""], correctIndex: 0 }] });
      onCreated();
    } catch (err: any) { toast({ title: err?.message || "Xatolik yuz berdi", variant: "destructive" }); }
  };

  return (
    <div className="flex justify-end">
      <Dialog open={isOpen} onOpenChange={(o) => { setIsOpen(o); if (!o) form.reset(); }}>
        <DialogTrigger asChild>
          <Button className="gap-2"><Plus className="h-4 w-4" /> Qo'lda test yaratish</Button>
        </DialogTrigger>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Yangi test yaratish</DialogTitle></DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
              <FormField control={form.control} name="title" render={({ field }) => (
                <FormItem><FormLabel>Test nomi</FormLabel><FormControl><Input placeholder="Masalan: 1-bob yakuniy test" {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField control={form.control} name="groupId" render={({ field }) => (
                  <FormItem><FormLabel>Guruh</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value?.toString() || ""}>
                      <FormControl><SelectTrigger><SelectValue placeholder="Guruh tanlang" /></SelectTrigger></FormControl>
                      <SelectContent>{groups?.map((g: any) => <SelectItem key={g.id} value={g.id.toString()}>{g.name}</SelectItem>)}</SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="subjectId" render={({ field }) => (
                  <FormItem><FormLabel>Fan</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value?.toString() || ""}>
                      <FormControl><SelectTrigger><SelectValue placeholder="Fan tanlang" /></SelectTrigger></FormControl>
                      <SelectContent>{subjects?.map((s: any) => <SelectItem key={s.id} value={s.id.toString()}>{s.name}</SelectItem>)}</SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed px-3 py-2">
                  <Upload className="h-4 w-4 text-primary" />
                  <span className="text-sm text-muted-foreground">Rasm, PDF, Excel, Word, CSV, JSON yoki matn — AI to'g'ri javoblarni belgilaydi</span>
                  <label className="ml-auto">
                    <input
                      type="file"
                      accept="image/*,.pdf,.xlsx,.xls,.csv,.tsv,.docx,.doc,.txt,.md,.json"
                      className="hidden"
                      disabled={importing}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) importFile(file);
                        e.currentTarget.value = "";
                      }}
                    />
                    <span className={`inline-flex items-center rounded-md border px-3 py-1.5 text-sm ${importing ? "cursor-wait opacity-70" : "cursor-pointer hover:bg-muted"}`}>
                      {importing ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Upload className="h-3.5 w-3.5 mr-1" />}
                      {importing ? "AI o'qimoqda..." : "Fayl tanlash"}
                    </span>
                  </label>
                </div>
                <p className="text-xs text-muted-foreground">
                  Istalgan formatni yuklash mumkin: <b>rasm (.png, .jpg)</b>, <b>PDF</b>, <b>Excel (.xlsx, .xls)</b>,{" "}
                  <b>Word (.docx)</b>, <b>CSV</b>, <b>JSON</b> yoki matn. AI savollar va variantlarni ajratib oladi hamda
                  har bir savolning <b>to'g'ri javobini avtomatik topib belgilaydi</b> (faylda javob ko'rsatilgan bo'lsa, o'shanga tayanadi).
                  Sarlavha qatori bo'lsa avtomatik o'tkaziladi.
                </p>
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold">Savollar</h3>
                  <Button type="button" variant="outline" size="sm" onClick={() => append({ question: "", options: ["", "", "", ""], correctIndex: 0 })}>
                    <Plus className="mr-1 h-3.5 w-3.5" /> Savol qo'shish
                  </Button>
                </div>
                {fields.map((field, qIdx) => (
                  <Card key={field.id} className="border-primary/20">
                    <CardContent className="pt-4 space-y-3">
                      <div className="flex items-start gap-2">
                        <span className="text-sm font-bold text-primary mt-2.5 shrink-0">{qIdx + 1}.</span>
                        <FormField control={form.control} name={`questions.${qIdx}.question`} render={({ field }) => (
                          <FormItem className="flex-1"><FormControl><Input placeholder="Savol matni..." {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                        {fields.length > 1 && (
                          <Button type="button" variant="ghost" size="icon" onClick={() => remove(qIdx)} className="text-destructive shrink-0"><Trash2 className="h-4 w-4" /></Button>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2 pl-6">
                        {(["A", "B", "C", "D"] as const).map((label, oIdx) => (
                          <FormField key={oIdx} control={form.control} name={`questions.${qIdx}.options.${oIdx}` as any} render={({ field }) => (
                            <FormItem>
                              <div className="flex items-center gap-2">
                                <input type="radio" name={`correct-${qIdx}`} checked={form.watch(`questions.${qIdx}.correctIndex`) === oIdx}
                                  onChange={() => form.setValue(`questions.${qIdx}.correctIndex`, oIdx)} className="accent-primary" />
                                <span className="text-xs font-bold text-muted-foreground w-4">{label}</span>
                                <FormControl>
                                  <Input placeholder={`${label} variant`} className="h-8 text-sm" value={String(field.value ?? "")} onChange={field.onChange} onBlur={field.onBlur} name={field.name} ref={field.ref} />
                                </FormControl>
                              </div>
                              <FormMessage />
                            </FormItem>
                          )} />
                        ))}
                      </div>
                      <p className="text-xs text-muted-foreground pl-6">To'g'ri javobni radio tugma orqali belgilang</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
              <DialogFooter>
                <Button type="submit">Testni saqlash</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Edit Test Dialog ────────────────────────────────────────────────
function EditTestDialog({ testId, groups, subjects, onUpdated, onClose }: { testId: number; groups: any[]; subjects: any[]; onUpdated: () => void; onClose: () => void }) {
  const { toast } = useToast();
  const { data: testDetail, isLoading } = useQuery<any>({
    queryKey: ["test-detail-teacher", testId],
    queryFn: () => apiFetch(`/tests/${testId}`).then((r) => r.json()),
    enabled: !!testId,
  });

  const [title, setTitle] = useState("");
  const [groupId, setGroupId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [questions, setQuestions] = useState([{ question: "", options: ["", "", "", ""], correctIndex: 0 }]);
  const [saving, setSaving] = useState(false);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (testDetail) {
      setTitle(testDetail.title || "");
      setGroupId(testDetail.groupId ? String(testDetail.groupId) : "all");
      setSubjectId(String(testDetail.subjectId || ""));
      setQuestions(testDetail.questions?.length ? testDetail.questions : [{ question: "", options: ["", "", "", ""], correctIndex: 0 }]);
      setInitialized(true);
    }
  }, [testDetail]);

  const addQuestion = () => setQuestions((q) => [...q, { question: "", options: ["", "", "", ""], correctIndex: 0 }]);
  const removeQuestion = (i: number) => setQuestions((q) => q.filter((_, idx) => idx !== i));
  const updateQuestion = (i: number, key: string, val: any) =>
    setQuestions((q) => q.map((item, idx) => (idx === i ? { ...item, [key]: val } : item)));
  const updateOption = (qi: number, oi: number, val: string) =>
    setQuestions((q) => q.map((item, idx) => idx === qi ? { ...item, options: item.options.map((o, j) => j === oi ? val : o) } : item));

  const save = async () => {
    if (!title.trim() || !subjectId) { toast({ title: "Test nomi va fanni kiriting", variant: "destructive" }); return; }
    setSaving(true);
    try {
      const r = await apiFetch(`/tests/${testId}`, {
        method: "PATCH",
        body: JSON.stringify({
          title: title.trim(),
          groupId: groupId === "all" ? null : parseInt(groupId),
          subjectId: parseInt(subjectId),
          questions,
        }),
      });
      if (!r.ok) throw new Error();
      toast({ title: "✅ Test yangilandi!" });
      onUpdated();
      onClose();
    } catch { toast({ title: "Xatolik yuz berdi", variant: "destructive" }); }
    setSaving(false);
  };

  if (isLoading) return (
    <DialogContent><div className="py-8 text-center text-muted-foreground">Yuklanmoqda...</div></DialogContent>
  );

  return (
    <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
      <DialogHeader><DialogTitle>Testni tahrirlash</DialogTitle></DialogHeader>
      <div className="space-y-4">
        <div><Label>Test nomi *</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1" /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>Guruh</Label>
            <Select value={groupId} onValueChange={setGroupId}>
              <SelectTrigger className="mt-1"><SelectValue placeholder="Tanlang" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Barcha guruhlar</SelectItem>
                {groups?.map((g: any) => <SelectItem key={g.id} value={String(g.id)}>{g.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div><Label>Fan *</Label>
            <Select value={subjectId} onValueChange={setSubjectId}>
              <SelectTrigger className="mt-1"><SelectValue placeholder="Tanlang" /></SelectTrigger>
              <SelectContent>{subjects?.map((s: any) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label>Savollar</Label>
            <Button type="button" variant="outline" size="sm" onClick={addQuestion}><Plus className="h-3.5 w-3.5 mr-1" /> Savol</Button>
          </div>
          {questions.map((q, qi) => (
            <Card key={qi} className="border-primary/20">
              <CardContent className="pt-4 space-y-3">
                <div className="flex gap-2">
                  <span className="text-primary font-bold text-sm mt-2 shrink-0">{qi + 1}.</span>
                  <Input value={q.question} onChange={(e) => updateQuestion(qi, "question", e.target.value)} placeholder="Savol matni..." className="flex-1" />
                  {questions.length > 1 && <Button type="button" variant="ghost" size="icon" onClick={() => removeQuestion(qi)} className="text-destructive shrink-0"><Trash2 className="h-4 w-4" /></Button>}
                </div>
                <div className="grid grid-cols-2 gap-2 pl-6">
                  {(["A", "B", "C", "D"] as const).map((lbl, oi) => (
                    <div key={oi} className="flex items-center gap-2">
                      <input type="radio" name={`edit-correct-${qi}`} checked={q.correctIndex === oi} onChange={() => updateQuestion(qi, "correctIndex", oi)} className="accent-primary" />
                      <span className="text-xs font-bold text-muted-foreground w-4">{lbl}</span>
                      <Input value={q.options[oi]} onChange={(e) => updateOption(qi, oi, e.target.value)} placeholder={`${lbl} variant`} className="h-8 text-sm" />
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Bekor</Button>
        <Button onClick={save} disabled={saving}>{saving ? "Saqlanmoqda..." : "Saqlash"}</Button>
      </DialogFooter>
    </DialogContent>
  );
}

// ─── Main Page ────────────────────────────────────────────────────
export default function TeacherTestsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: tests, isLoading } = useListTests({});
  const { data: groups } = useListGroups({ teacherId: user?.profileId ?? undefined });
  const { data: subjects } = useListSubjects();
  const deleteTest = useDeleteTest();
  const [editTestId, setEditTestId] = useState<number | null>(null);

  const handleDelete = (id: number) => {
    if (!confirm("Testni o'chirishni tasdiqlaysizmi?")) return;
    deleteTest.mutate({ id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListTestsQueryKey() });
        toast({ title: "Test o'chirildi" });
      },
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-serif font-bold tracking-tight">Testlar</h1>
        <p className="text-muted-foreground mt-1">AI yordamida test yarating yoki qo'lda kiriting.</p>
      </div>

      <Tabs defaultValue="ai">
        <TabsList>
          <TabsTrigger value="ai" className="gap-1.5"><Sparkles className="h-4 w-4" /> AI bilan yaratish</TabsTrigger>
          <TabsTrigger value="manual" className="gap-1.5"><Plus className="h-4 w-4" /> Qo'lda yaratish</TabsTrigger>
          <TabsTrigger value="list" className="gap-1.5"><CheckSquare className="h-4 w-4" /> Barcha testlar</TabsTrigger>
        </TabsList>

        <TabsContent value="ai" className="mt-4">
          <AiTab
            subjects={subjects}
            teacherId={user?.profileId ?? 0}
            onCreated={() => queryClient.invalidateQueries({ queryKey: getListTestsQueryKey() })}
          />
        </TabsContent>

        <TabsContent value="manual" className="mt-4">
          <ManualTab
            groups={groups}
            subjects={subjects}
            teacherId={user?.profileId ?? 0}
            onCreated={() => queryClient.invalidateQueries({ queryKey: getListTestsQueryKey() })}
          />
        </TabsContent>

        <TabsContent value="list" className="mt-4">
          {isLoading ? (
            <div className="py-8 text-center text-muted-foreground">Yuklanmoqda...</div>
          ) : !tests?.length ? (
            <div className="py-12 text-center border border-dashed rounded-lg text-muted-foreground">
              Hozircha testlar yo'q. Yuqoridagi tablar orqali yangi test qo'shing.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {tests.map((t) => (
                <Card key={t.id} className="hover:shadow-md transition-shadow">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-base leading-snug">{t.title}</CardTitle>
                      <div className="flex shrink-0 -mt-1 -mr-2">
                        <Button variant="ghost" size="icon" title="Chop etish" onClick={() => printTest(t.id, t.title)}>
                          <Printer className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => setEditTestId(t.id)}>
                          <Edit2 className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" className="text-destructive hover:bg-destructive/10" onClick={() => handleDelete(t.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <div className="flex flex-wrap gap-2">
                      <Badge variant="secondary">{t.groupName || "Barcha guruhlar"}</Badge>
                      <Badge variant="outline">{t.subjectName}</Badge>
                      {(t.authorName || t.teacherName) && (
                        <Badge variant="outline">{t.authorName || t.teacherName}</Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-1 text-sm text-muted-foreground">
                      <HelpCircle className="h-3.5 w-3.5" /> {t.questionCount} ta savol
                    </div>
                    <div className="text-xs text-muted-foreground">{format(new Date(t.createdAt), "dd.MM.yyyy")}</div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={!!editTestId} onOpenChange={(o) => { if (!o) setEditTestId(null); }}>
        {editTestId && (
          <EditTestDialog
            testId={editTestId}
            groups={groups as any[] ?? []}
            subjects={subjects as any[] ?? []}
            onUpdated={() => queryClient.invalidateQueries({ queryKey: getListTestsQueryKey() })}
            onClose={() => setEditTestId(null)}
          />
        )}
      </Dialog>
    </div>
  );
}
