import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Sparkles, CheckCircle2, AlertTriangle, ShieldCheck } from "lucide-react";

type AiSettings = {
  configured: boolean;
  keyPreview: string | null;
  looksValid: boolean;
  model: string;
};

type AiTestResult = { ok: boolean; message: string };

export function AiSettingsCard() {
  const { toast } = useToast();
  const [aiSettings, setAiSettings] = useState<AiSettings | null>(null);
  const [aiKey, setAiKey] = useState("");
  const [aiModel, setAiModel] = useState("gemini-2.5-flash");
  const [aiSaving, setAiSaving] = useState(false);
  const [aiTesting, setAiTesting] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiTestResult, setAiTestResult] = useState<AiTestResult | null>(null);

  useEffect(() => {
    fetch("/api/owner/ai-settings", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: AiSettings | null) => {
        if (d) {
          setAiSettings(d);
          if (d.model) setAiModel(d.model);
        }
      })
      .catch(() => {});
  }, []);

  const saveAiSettings = async () => {
    setAiError("");
    setAiTestResult(null);
    if (aiKey.trim().length < 20) {
      setAiError("API kalitni AI Studio sahifasidan to'liq nusxalab qo'ying.");
      return;
    }
    setAiSaving(true);
    try {
      const res = await fetch("/api/owner/ai-settings/save", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey: aiKey.trim(), model: aiModel.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || "Kalitni saqlab bo'lmadi");
      }
      setAiSettings(data as AiSettings);
      setAiKey("");
      toast({ title: "AI kaliti tekshirildi va saqlandi", description: "Endi test yaratish bo'limi ishlaydi." });
    } catch (err) {
      setAiError((err as Error).message || "Xatolik yuz berdi");
    } finally {
      setAiSaving(false);
    }
  };

  const testCurrentSettings = async () => {
    setAiError("");
    setAiTestResult(null);
    setAiTesting(true);
    try {
      const res = await fetch("/api/owner/ai-settings/test", {
        method: "POST",
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAiTestResult({ ok: false, message: (data as { error?: string }).error || "Kalitni tekshirib bo'lmadi" });
      } else {
        setAiTestResult({ ok: true, message: (data as { message?: string }).message || "Kalit ishlayapti." });
      }
    } catch {
      setAiTestResult({ ok: false, message: "Serverga ulanib bo'lmadi. Qayta urinib ko'ring." });
    } finally {
      setAiTesting(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-primary" /> AI sozlamalari (Gemini)
        </CardTitle>
        <CardDescription>
          «AI bilan test yaratish» bo'limi ishlashi uchun Google Gemini API kaliti. Kalit ishlamay
          qolsa, shu joydan yangisini qo'yib almashtiring.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Holat:</span>
          {aiSettings?.configured ? (
            aiSettings.looksValid ? (
              <Badge className="gap-1 bg-emerald-600 hover:bg-emerald-600">
                <CheckCircle2 className="h-3 w-3" /> Kalit o'rnatilgan
              </Badge>
            ) : (
              <Badge variant="destructive" className="gap-1">
                <AlertTriangle className="h-3 w-3" /> Kalit yaroqsiz
              </Badge>
            )
          ) : (
            <Badge variant="destructive" className="gap-1">
              <AlertTriangle className="h-3 w-3" /> Sozlanmagan
            </Badge>
          )}
          {aiSettings?.keyPreview && (
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
              {aiSettings.keyPreview}
            </code>
          )}
          {aiSettings?.model && (
            <span className="text-xs text-muted-foreground">Model: {aiSettings.model}</span>
          )}
        </div>

        {aiSettings?.configured && !aiSettings.looksValid && (
          <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Hozirgi kalit Gemini kalitiga o'xshamaydi (odatda <code>AIza...</code> bilan boshlanadi).
            Shu sababli AI test yaratish ishlamayotgan bo'lishi mumkin. Quyiga yangi kalitni qo'ying.
          </p>
        )}

        <div className="rounded-lg border bg-muted/30 p-3 text-sm space-y-1.5">
          <p className="font-medium">Yangi kalitni qanday olish mumkin (bepul):</p>
          <ol className="list-decimal pl-5 space-y-1 text-muted-foreground">
            <li>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                className="text-primary underline"
              >
                aistudio.google.com/apikey
              </a>{" "}
              sahifasini oching va Google hisobingiz bilan kiring.
            </li>
            <li>«Create API key» tugmasini bosing.</li>
            <li>Hosil bo'lgan <code>AIza...</code> kalitni nusxalab, quyiga qo'ying.</li>
          </ol>
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium" htmlFor="ai-key-input">Yangi API kalit</label>
          <Input
            id="ai-key-input"
            type="password"
            value={aiKey}
            onChange={(e) => setAiKey(e.target.value)}
            placeholder="AIza..."
            autoComplete="off"
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-medium" htmlFor="ai-model-input">Model</label>
          <Input
            id="ai-model-input"
            value={aiModel}
            onChange={(e) => setAiModel(e.target.value)}
            placeholder="gemini-2.5-flash"
          />
          <p className="text-xs text-muted-foreground">
            Odatda o'zgartirish shart emas. «Model topilmadi» xatosi chiqsa, shu joyga{" "}
            <code>gemini-2.5-flash</code> yozib qayta saqlang.
          </p>
        </div>
        {aiError && (
          <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {aiError}
          </p>
        )}
        {aiTestResult && (
          <p
            className={
              aiTestResult.ok
                ? "rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
                : "rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            }
          >
            {aiTestResult.message}
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Kalit faqat serverdagi .env faylida saqlanadi va boshqa adminlarga ko'rinmaydi.
        </p>
      </CardContent>
      <CardFooter className="border-t bg-muted/20 px-6 py-4 flex flex-wrap gap-2">
        <Button type="button" onClick={saveAiSettings} disabled={aiSaving} className="gap-2">
          {aiSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {aiSaving ? "Tekshirilmoqda..." : "Saqlash va tekshirish"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={testCurrentSettings}
          disabled={aiTesting || !aiSettings?.configured}
          className="gap-2"
        >
          {aiTesting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
          {aiTesting ? "Tekshirilmoqda..." : "Joriy kalitni tekshirish"}
        </Button>
      </CardFooter>
    </Card>
  );
}
