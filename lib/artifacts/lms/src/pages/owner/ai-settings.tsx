import { AiSettingsCard } from "@/components/ai-settings-card";

export default function OwnerAiSettingsPage() {
  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div>
        <h1 className="text-3xl font-serif font-bold tracking-tight">AI sozlamalari</h1>
        <p className="text-muted-foreground mt-1">
          Gemini API kalitini almashtirish va tekshirish. «AI bilan test yaratish» ishlamay qolsa,
          shu bo'limdan yangi kalit qo'ying.
        </p>
      </div>
      <AiSettingsCard />
    </div>
  );
}
