import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useListGroups, useListSubjects, useListTeachers } from "@workspace/api-client-react";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Plus, Trash2, CheckSquare, HelpCircle, Sparkles, Loader2,
  Edit2, RotateCcw, ChevronDown, ChevronUp, Upload, Printer,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { useAuth } from "@/components/auth-provider";

function apiFetch(path: string, opts?: RequestInit) {
  return fetch(`/api${path}`, { credentials: "include", headers: { "Content-Type": "application/json" }, ...opts });
}

/** Testni chop etish uchun alohida oynada ochadi. */
async function printTest(testId: number, title: string) {
  const res = await apiFetch(`/tests/${testId}`);
  if (!res.ok) return;
  const test = await res.json();
  const questions = Array.isArray(test.questions) ? test.questions : [];
  const letters = ["A", "B", "C", "D"];
  const html = `<!doctype html><html><head><meta charset="utf-8" />
    <title>${title}</title>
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
    <div class="meta">Guruh: ${test.groupName || "—"} • Fan: ${test.subjectName || "—"} • Savollar: ${questions.length} ta</div>
    <div class="name">F.I.SH: _______________________________ &nbsp;&nbsp; Sana: ____________</div>
    ${questions.map((q: any, i: number) => `
      <div class="q">
        <p>${i + 1}. ${q.question}</p>
        ${(q.options || []).map((o: string, oi: number) => `<div class="opt">${letters[oi] || ""}) ${o}</div>`).join("")}
      </div>`).join("")}
    </body></html>`;
  const win = window.open("", "_blank", "width=800,height=900");
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 250);
}

function useAllTests() {
  return useQuery({ queryKey: ["tests-admin"], queryFn: () => apiFetch("/tests").then((r) => r.json()) });
}

// ─── AI Generation Panel ────────────────────────────────────────────
interface AiPanelProps {
  groups: any[];
  subjects: any[];
  teachers: any[];
  isAdmin: boolean;
  fixedTeacherId: number | null;
  onCreated: () => void;
}

function AiGenerationPanel({ groups, subjects, teachers, isAdmin, fixedTeacherId, onCreated }: AiPanelProps) {
  const { toast } = useToast();
  const [title, setTitle] = useState("");
  const [topics, setTopics] = useState("");
  const [questionCount, setQuestionCount] = useState("10");
  const [groupId, setGroupId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [teacherId, setTeacherId] = useState(isAdmin ? "" : String(fixedTeacherId ?? ""));
  const [generating, setGenerating] = useState(false);
  const [generatedQuestions, setGeneratedQuestions] = useState<any[] | null>(null);
  const [genSource, setGenSource] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const generate = async () => {
    if (!title.trim() || !topics.trim()) {
      toast({ title: "Test nomi va mavzularni kiriting", variant: "destructive" });
      return;
    }
    setGenerating(true);
    try {
      const r = await apiFetch("/tests/generate-ai", {
        method: "POST",
        body: JSON.stringify({ title: title.trim(), topics: topics.trim(), questionCount }),
      });
      if (!r.ok) {
        const err = await r.json();
        throw new Error(err.error || "Xatolik");
      }
      const data = await r.json();
      setGeneratedQuestions(data.questions || []);
      setGenSource(data.source || null);
      if (data.source === "local") {
        toast({
          title: `✅ ${data.questions?.length} ta savol tayyor`,
          description: "AI kaliti ishlamadi — zaxira generator ishlatildi. Sifat uchun sayt egasi «AI sozlamalari» bo'limida Gemini kalitini yangilashi mumkin.",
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
    if (!groupId || !subjectId) {
      toast({ title: "Guruh va fanni tanlang", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const payload: any = {
        title: title.trim(),
        groupId: parseInt(groupId),
        subjectId: parseInt(subjectId),
        questions: generatedQuestions,
      };
      if (teacherId) payload.teacherId = parseInt(teacherId);
      const r = await apiFetch("/tests", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (!r.ok) throw new Error("Saqlashda xatolik");
      toast({ title: "✅ Test saqlandi!" });
      setTitle(""); setTopics(""); setGeneratedQuestions(null); setGenSource(null); setGroupId(""); setSubjectId("");
      onCreated();
    } catch (err: any) {
      toast({ title: err.message, variant: "destructive" });
    }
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
            <Input value={title} onChange={(e) => setTitle(e.target.value)}
              placeholder="Masalan: Algebra — 1-bob yakuniy test" className="mt-1" />
          </div>
          <div>
            <Label>Mavzular *</Label>
            <Textarea value={topics} onChange={(e) => setTopics(e.target.value)} className="mt-1 min-h-[80px]"
              placeholder="Masalan: Kvadrat tenglamalar, kvadrat tengsizliklar, grafik usullari" />
          </div>
          <div className="grid grid-cols-2 gap-3">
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
        </div>

        <Button onClick={generate} disabled={generating} className="gap-2">
          {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {generating ? "Yaratilmoqda..." : "AI bilan test yaratish"}
        </Button>
      </div>

      {/* Generated questions preview */}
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

          <div className="max-h-80 overflow-y-auto space-y-3 rounded-lg border p-3">
            {generatedQuestions.map((q, i) => (
              <div key={i} className="rounded-lg border bg-muted/30 p-3 text-sm">
                <p className="font-medium"><span className="text-primary font-bold">{i + 1}.</span> {q.question}</p>
                <div className="mt-2 grid grid-cols-2 gap-1">
                  {q.options.map((opt: string, oi: number) => (
                    <p key={oi} className={`text-xs px-2 py-1 rounded ${oi === q.correctIndex ? "bg-green-100 text-green-700 font-medium" : "text-muted-foreground"}`}>
                      {["A", "B", "C", "D"][oi]}. {opt}
                    </p>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3 border-t pt-4">
            <div>
              <Label>Guruh *</Label>
              <Select value={groupId} onValueChange={setGroupId}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="Guruh tanlang" /></SelectTrigger>
                <SelectContent>
                  {groups.map((g) => <SelectItem key={g.id} value={String(g.id)}>{g.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Fan *</Label>
              <Select value={subjectId} onValueChange={setSubjectId}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="Fan tanlang" /></SelectTrigger>
                <SelectContent>
                  {subjects.map((s: any) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {isAdmin && (
              <div className="col-span-2">
                <Label>O'qituvchi (ixtiyoriy)</Label>
                <Select value={teacherId} onValueChange={setTeacherId}>
                  <SelectTrigger className="mt-1"><SelectValue placeholder="O'qituvchi tanlang" /></SelectTrigger>
                  <SelectContent>
                    {teachers.map((t: any) => (
                      <SelectItem key={t.id} value={String(t.id)}>
                        {t.firstName ? `${t.firstName} ${t.lastName ?? ""}`.trim() : t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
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

// ─── Manual Create Dialog ────────────────────────────────────────────
function ManualCreateDialog({ groups, subjects, teachers, isAdmin, fixedTeacherId, onCreated, onClose }: any) {
  const { toast } = useToast();
  const [title, setTitle] = useState("");
  const [groupId, setGroupId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [teacherId, setTeacherId] = useState(isAdmin ? "" : String(fixedTeacherId ?? ""));
  const [questions, setQuestions] = useState([{ question: "", options: ["", "", "", ""], correctIndex: 0 }]);
  const [bulkCount, setBulkCount] = useState("10");
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);

  const addQuestion = () => setQuestions((q) => [...q, { question: "", options: ["", "", "", ""], correctIndex: 0 }]);
  const removeQuestion = (i: number) => setQuestions((q) => q.filter((_, idx) => idx !== i));
  const updateQuestion = (i: number, key: string, val: any) =>
    setQuestions((q) => q.map((item, idx) => (idx === i ? { ...item, [key]: val } : item)));
  const updateOption = (qi: number, oi: number, val: string) =>
    setQuestions((q) => q.map((item, idx) => idx === qi ? { ...item, options: item.options.map((o, j) => j === oi ? val : o) } : item));
  const generateBulk = () => {
    const n = Math.min(100, Math.max(1, parseInt(bulkCount) || 10));
    setQuestions(Array.from({ length: n }, () => ({ question: "", options: ["", "", "", ""], correctIndex: 0 })));
  };

  const importFile = async (file: File) => {
    setImporting(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await fetch("/api/tests/import-questions", { method: "POST", credentials: "include", body: fd });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data?.error || "Faylni o'qib bo'lmadi");
      if (data.questions?.length) {
        setQuestions(data.questions);
        toast({ title: `✅ ${data.questions.length} ta savol fayldan yuklandi` });
      }
    } catch (err: any) {
      toast({ title: "Xatolik", description: err?.message || "Import xatoligi", variant: "destructive" });
    }
    setImporting(false);
  };

  const save = async () => {
    if (!title.trim() || !groupId || !subjectId) { toast({ title: "Barcha maydonlarni to'ldiring", variant: "destructive" }); return; }
    const filled = questions.filter((q) => q.question.trim() && q.options.some((o) => o.trim()));
    if (!filled.length) { toast({ title: "Kamida bitta savol kiriting", variant: "destructive" }); return; }
    setSaving(true);
    try {
      const payload: any = { title: title.trim(), groupId: parseInt(groupId), subjectId: parseInt(subjectId), questions: filled };
      if (teacherId) payload.teacherId = parseInt(teacherId);
      const r = await apiFetch("/tests", { method: "POST", body: JSON.stringify(payload) });
      if (!r.ok) {
        const err = await r.json().catch(() => ({}));
        throw new Error(err?.error || "Saqlashda xatolik");
      }
      toast({ title: "✅ Test saqlandi!" }); onCreated(); onClose();
    } catch (err: any) {
      toast({ title: err?.message || "Xatolik", variant: "destructive" });
    }
    setSaving(false);
  };

  return (
    <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
      <DialogHeader><DialogTitle>Qo'lda test yaratish</DialogTitle></DialogHeader>
      <div className="space-y-4">
        <div><Label>Test nomi *</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1" placeholder="Test sarlavhasi" /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>Guruh *</Label>
            <Select value={groupId} onValueChange={setGroupId}>
              <SelectTrigger className="mt-1"><SelectValue placeholder="Tanlang" /></SelectTrigger>
              <SelectContent>{groups.map((g: any) => <SelectItem key={g.id} value={String(g.id)}>{g.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label>Fan *</Label>
            <Select value={subjectId} onValueChange={setSubjectId}>
              <SelectTrigger className="mt-1"><SelectValue placeholder="Tanlang" /></SelectTrigger>
              <SelectContent>{subjects.map((s: any) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {isAdmin && (
            <div className="col-span-2">
              <Label>O'qituvchi (ixtiyoriy)</Label>
              <Select value={teacherId} onValueChange={setTeacherId}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="O'qituvchi tanlang" /></SelectTrigger>
                <SelectContent>
                  {teachers.map((t: any) => (
                    <SelectItem key={t.id} value={String(t.id)}>
                      {t.firstName ? `${t.firstName} ${t.lastName ?? ""}`.trim() : t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        <div className="space-y-3">
          {/* Excel / CSV import */}
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed px-3 py-2">
            <Upload className="h-4 w-4 text-primary" />
            <span className="text-sm text-muted-foreground">
              Excel, CSV, Word (.docx) yoki matn fayldan savollarni yuklash
            </span>
            <label className="ml-auto">
              <input
                type="file"
                accept=".xlsx,.csv,.tsv,.docx,.txt,.md"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) importFile(file);
                  e.currentTarget.value = "";
                }}
              />
              <Button type="button" variant="outline" size="sm" asChild disabled={importing}>
                <span className="cursor-pointer">
                  {importing ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Upload className="h-3.5 w-3.5 mr-1" />}
                  Fayl tanlash
                </span>
              </Button>
            </label>
          </div>
          <p className="text-xs text-muted-foreground">
            Jadval formati: <b>Savol | A | B | C | D | To'g'ri javob (A/B/C/D)</b>. Sarlavha qatori bo'lsa avtomatik o'tkaziladi. Word (.docx) va matn (.txt) fayllarida: savol raqam bilan, variantlar A) B) C) D) ko'rinishida yoziladi, oxirida «To'g'ri javob: A» qatori bo'lishi mumkin.
          </p>

          {/* Bulk generate */}
          <div className="flex items-center gap-2 bg-muted/40 rounded-lg px-3 py-2">
            <span className="text-sm text-muted-foreground">Bir vaqtda</span>
            <Input
              type="number" min={1} max={100}
              value={bulkCount}
              onChange={(e) => setBulkCount(e.target.value)}
              className="w-20 h-8"
            />
            <span className="text-sm text-muted-foreground">ta savol shablon</span>
            <Button type="button" variant="outline" size="sm" onClick={generateBulk} className="ml-auto text-xs">Yaratish</Button>
          </div>
          <div className="flex items-center justify-between">
            <Label>Savollar ({questions.length} ta)</Label>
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
                      <input type="radio" name={`correct-${qi}`} checked={q.correctIndex === oi} onChange={() => updateQuestion(qi, "correctIndex", oi)} className="accent-primary" />
                      <span className="text-xs font-bold text-muted-foreground w-4">{lbl}</span>
                      <Input value={q.options[oi]} onChange={(e) => updateOption(qi, oi, e.target.value)} placeholder={`${lbl} variant`} className="h-8 text-sm" />
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground pl-6">To'g'ri javobni radio tugma orqali belgilang</p>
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

// ─── Edit Test Dialog ────────────────────────────────────────────────
function EditTestDialog({ testId, groups, subjects, onUpdated, onClose }: { testId: number; groups: any[]; subjects: any[]; onUpdated: () => void; onClose: () => void }) {
  const { toast } = useToast();
  const { data: testDetail, isLoading } = useQuery<any>({
    queryKey: ["test-detail", testId],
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
    if (testDetail && !initialized) {
      let q = testDetail.questions;
      if (typeof q === "string") {
        try { q = JSON.parse(q); } catch { q = []; }
      }
      setTitle(testDetail.title || "");
      setGroupId(String(testDetail.groupId || ""));
      setSubjectId(String(testDetail.subjectId || ""));
      setQuestions(Array.isArray(q) && q.length ? q : [{ question: "", options: ["", "", "", ""], correctIndex: 0 }]);
      setInitialized(true);
    }
  }, [testDetail, initialized]);

  const addQuestion = () => setQuestions((q) => [...q, { question: "", options: ["", "", "", ""], correctIndex: 0 }]);
  const removeQuestion = (i: number) => setQuestions((q) => q.filter((_, idx) => idx !== i));
  const updateQuestion = (i: number, key: string, val: any) =>
    setQuestions((q) => q.map((item, idx) => (idx === i ? { ...item, [key]: val } : item)));
  const updateOption = (qi: number, oi: number, val: string) =>
    setQuestions((q) => q.map((item, idx) => idx === qi ? { ...item, options: item.options.map((o, j) => j === oi ? val : o) } : item));

  const save = async () => {
    if (!title.trim() || !groupId || !subjectId) { toast({ title: "Barcha maydonlarni to'ldiring", variant: "destructive" }); return; }
    setSaving(true);
    try {
      const r = await apiFetch(`/tests/${testId}`, {
        method: "PATCH",
        body: JSON.stringify({ title: title.trim(), groupId: parseInt(groupId), subjectId: parseInt(subjectId), questions }),
      });
      if (!r.ok) throw new Error();
      toast({ title: "✅ Test yangilandi!" });
      onUpdated();
      onClose();
    } catch { toast({ title: "Xatolik", variant: "destructive" }); }
    setSaving(false);
  };

  if (isLoading) return (
    <DialogContent>
      <div className="py-8 text-center text-muted-foreground">Yuklanmoqda...</div>
    </DialogContent>
  );

  return (
    <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
      <DialogHeader><DialogTitle>Testni tahrirlash</DialogTitle></DialogHeader>
      <div className="space-y-4">
        <div><Label>Test nomi *</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1" placeholder="Test sarlavhasi" /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>Guruh *</Label>
            <Select value={groupId} onValueChange={setGroupId}>
              <SelectTrigger className="mt-1"><SelectValue placeholder="Tanlang" /></SelectTrigger>
              <SelectContent>{groups.map((g: any) => <SelectItem key={g.id} value={String(g.id)}>{g.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label>Fan *</Label>
            <Select value={subjectId} onValueChange={setSubjectId}>
              <SelectTrigger className="mt-1"><SelectValue placeholder="Tanlang" /></SelectTrigger>
              <SelectContent>{subjects.map((s: any) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}</SelectContent>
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
export default function AdminTestsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { data: tests, isLoading, refetch } = useAllTests();
  const { data: groups = [] } = useListGroups();
  const { data: subjects = [] } = useListSubjects();
  const { data: teachers = [] } = useListTeachers();
  const isAdmin = user?.role === "admin" || user?.role === "owner";
  const fixedTeacherId = !isAdmin ? (user?.profileId ?? null) : null;
  const [manualOpen, setManualOpen] = useState(false);
  const [editTestId, setEditTestId] = useState<number | null>(null);

  const handleDelete = async (id: number) => {
    if (!confirm("Testni o'chirasizmi?")) return;
    await apiFetch(`/tests/${id}`, { method: "DELETE" });
    refetch();
    toast({ title: "Test o'chirildi" });
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-serif font-bold tracking-tight">Testlar</h1>
          <p className="text-muted-foreground mt-1">AI yordamida test yarating yoki qo'lda kiriting.</p>
        </div>
        <Button variant="outline" onClick={() => setManualOpen(true)} className="gap-2">
          <Plus className="h-4 w-4" /> Qo'lda yaratish
        </Button>
      </div>

      <Tabs defaultValue="ai">
        <TabsList>
          <TabsTrigger value="ai" className="gap-1.5"><Sparkles className="h-4 w-4" /> AI bilan yaratish</TabsTrigger>
          <TabsTrigger value="list" className="gap-1.5"><CheckSquare className="h-4 w-4" /> Barcha testlar</TabsTrigger>
        </TabsList>

        <TabsContent value="ai" className="mt-4">
          <AiGenerationPanel
            groups={groups as any[]}
            subjects={subjects as any[]}
            teachers={teachers as any[]}
            isAdmin={isAdmin}
            fixedTeacherId={fixedTeacherId}
            onCreated={() => refetch()}
          />
        </TabsContent>

        <TabsContent value="list" className="mt-4">
          {isLoading ? (
            <div className="py-8 text-center text-muted-foreground">Yuklanmoqda...</div>
          ) : !tests?.length ? (
            <div className="py-12 text-center border border-dashed rounded-lg text-muted-foreground">
              Hozircha testlar yo'q.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {tests.map((t: any) => (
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
                      <Badge variant="secondary">{t.groupName}</Badge>
                      <Badge variant="outline">{t.subjectName}</Badge>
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

      <Dialog open={manualOpen} onOpenChange={setManualOpen}>
        {manualOpen && (
          <ManualCreateDialog
            groups={groups}
            subjects={subjects}
            teachers={teachers}
            isAdmin={isAdmin}
            fixedTeacherId={fixedTeacherId}
            onCreated={() => refetch()}
            onClose={() => setManualOpen(false)}
          />
        )}
      </Dialog>

      <Dialog open={!!editTestId} onOpenChange={(o) => { if (!o) setEditTestId(null); }}>
        {editTestId && (
          <EditTestDialog
            testId={editTestId}
            groups={groups as any[]}
            subjects={subjects as any[]}
            onUpdated={() => refetch()}
            onClose={() => setEditTestId(null)}
          />
        )}
      </Dialog>
    </div>
  );
}
