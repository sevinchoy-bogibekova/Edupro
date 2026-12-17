import { useGetMe, useUpdateProfile, useChangePassword, getGetMeQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { Loader2, KeyRound, User as UserIcon, Sparkles, CheckCircle2, AlertTriangle } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { Badge } from "@/components/ui/badge";

const roleLabels: Record<string, string> = {
  owner: "Sayt egasi",
  admin: "Administrator",
  teacher: "O'qituvchi",
  student: "O'quvchi",
  parent: "Ota-ona",
  receptionist: "Qabulxona",
};

const profileSchema = z.object({
  firstName: z.string().min(1, "Ism kiritilishi shart"),
  lastName: z.string().min(1, "Familiya kiritilishi shart"),
  phone: z.string().optional(),
  photoUrl: z.string().url("To'g'ri URL kiriting").optional().or(z.literal("")),
});

const passwordSchema = z.object({
  currentPassword: z.string().min(1, "Joriy parolni kiriting"),
  newPassword: z.string().min(8, "Yangi parol kamida 8 ta belgidan iborat bo'lishi kerak"),
  confirmPassword: z.string()
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: "Parollar mos kelmadi",
  path: ["confirmPassword"],
});

type AiSettings = {
  configured: boolean;
  keyPreview: string | null;
  looksValid: boolean;
  model: string;
};

export default function ProfilePage() {
  // staleTime: 0 — sahifaga kirganda har doim yangi ma'lumot olish
  const { data: user, isLoading } = useGetMe({ query: { queryKey: getGetMeQueryKey(), staleTime: 0, refetchOnMount: "always" } });
  const { refetchUser } = useAuth();
  const queryClient = useQueryClient();
  const updateProfile = useUpdateProfile();
  const changePassword = useChangePassword();
  const { toast } = useToast();

  const profileForm = useForm<z.infer<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      phone: "",
      photoUrl: "",
    },
  });

  const passwordForm = useForm<z.infer<typeof passwordSchema>>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  const isOwner = user?.role === "owner";
  const [aiSettings, setAiSettings] = useState<AiSettings | null>(null);
  const [aiKey, setAiKey] = useState("");
  const [aiModel, setAiModel] = useState("gemini-2.5-flash");
  const [aiSaving, setAiSaving] = useState(false);
  const [aiError, setAiError] = useState("");

  useEffect(() => {
    if (!isOwner) return;
    fetch("/api/owner/ai-settings", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: AiSettings | null) => {
        if (d) {
          setAiSettings(d);
          if (d.model) setAiModel(d.model);
        }
      })
      .catch(() => {});
  }, [isOwner]);

  const saveAiSettings = async () => {
    setAiError("");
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

  // Reset form when user data loads
  useEffect(() => {
    if (user && !('error' in user)) {
      profileForm.reset({
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone || "",
        photoUrl: user.photoUrl || "",
      });
    }
  }, [user, profileForm]);

  const onProfileSubmit = (values: z.infer<typeof profileSchema>) => {
    updateProfile.mutate({ data: values }, {
      onSuccess: () => {
        toast({ title: "Profil muvaffaqiyatli yangilandi" });
        // Cache'ni tozalab, yangi ma'lumot olamiz
        queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
        refetchUser();
      },
      onError: () => {
        toast({ title: "Profilni yangilashda xatolik", variant: "destructive" });
      }
    });
  };

  const onPasswordSubmit = (values: z.infer<typeof passwordSchema>) => {
    changePassword.mutate({ 
      data: { 
        currentPassword: values.currentPassword, 
        newPassword: values.newPassword 
      } 
    }, {
      onSuccess: () => {
        toast({ title: "Parol muvaffaqiyatli o'zgartirildi" });
        passwordForm.reset();
      },
      onError: (err: any) => {
        toast({ 
          title: "Parolni o'zgartirib bo'lmadi", 
          description: err.error || "Joriy parolni tekshiring.",
          variant: "destructive" 
        });
      }
    });
  };

  if (isLoading) {
    return <div className="space-y-6"><Skeleton className="h-64" /></div>;
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-3xl font-serif font-bold tracking-tight">Profil sozlamalari</h1>
        <p className="text-muted-foreground mt-1">Shaxsiy ma'lumotlaringiz va xavfsizlikni boshqarish.</p>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <div className="md:col-span-1 space-y-6">
          <Card>
            <CardContent className="pt-6 flex flex-col items-center text-center">
              <Avatar className="h-32 w-32 mb-4 border-4 border-background shadow-md">
                <AvatarImage src={user?.photoUrl || undefined} />
                <AvatarFallback className="text-4xl bg-primary/10 text-primary">
                  {user?.firstName?.[0]}{user?.lastName?.[0]}
                </AvatarFallback>
              </Avatar>
              <h3 className="text-xl font-bold">{user?.firstName} {user?.lastName}</h3>
              <p className="text-sm text-muted-foreground">{user?.username}</p>
              <div className="mt-4 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize bg-primary/10 text-primary">
                {roleLabels[user?.role || ""] || user?.role}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="md:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserIcon className="h-5 w-5 text-primary" /> Shaxsiy ma'lumotlar
              </CardTitle>
              <CardDescription>Aloqa ma'lumotlari va ochiq profilingizni yangilang.</CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...profileForm}>
                <form id="profile-form" onSubmit={profileForm.handleSubmit(onProfileSubmit)} className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <FormField
                      control={profileForm.control}
                      name="firstName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Ismi</FormLabel>
                          <FormControl><Input {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={profileForm.control}
                      name="lastName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Familiyasi</FormLabel>
                          <FormControl><Input {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <FormField
                    control={profileForm.control}
                    name="phone"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Telefon raqami</FormLabel>
                        <FormControl><Input {...field} placeholder="+998 90 123 45 67" /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={profileForm.control}
                    name="photoUrl"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Profil rasmi (URL)</FormLabel>
                        <FormControl><Input {...field} placeholder="https://example.com/rasm.jpg" /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </form>
              </Form>
            </CardContent>
            <CardFooter className="border-t bg-muted/20 px-6 py-4">
              <Button type="submit" form="profile-form" disabled={updateProfile.isPending}>
                {updateProfile.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Saqlash
              </Button>
            </CardFooter>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-destructive" /> Parolni o'zgartirish
              </CardTitle>
              <CardDescription>Xavfsizlik uchun uzun va tasodifiy paroldan foydalaning.</CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...passwordForm}>
                <form id="password-form" onSubmit={passwordForm.handleSubmit(onPasswordSubmit)} className="space-y-4">
                  <FormField
                    control={passwordForm.control}
                    name="currentPassword"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Joriy parol</FormLabel>
                        <FormControl><Input type="password" {...field} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <FormField
                      control={passwordForm.control}
                      name="newPassword"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Yangi parol</FormLabel>
                          <FormControl><Input type="password" {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={passwordForm.control}
                      name="confirmPassword"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Parolni tasdiqlang</FormLabel>
                          <FormControl><Input type="password" {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                </form>
              </Form>
            </CardContent>
            <CardFooter className="border-t bg-muted/20 px-6 py-4">
              <Button type="submit" form="password-form" variant="destructive" disabled={changePassword.isPending}>
                {changePassword.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Parolni yangilash
              </Button>
            </CardFooter>
          </Card>

          {isOwner && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-primary" /> AI sozlamalari (Gemini)
                </CardTitle>
                <CardDescription>
                  «AI bilan test yaratish» bo'limi ishlashi uchun Google Gemini API kaliti.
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
                </div>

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
                    Odatda o'zgartirish shart emas. Kalit ishlamasa model nomini tekshirib ko'ring.
                  </p>
                </div>
                {aiError && (
                  <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                    {aiError}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Kalit faqat serverdagi .env faylida saqlanadi va boshqa adminlarga ko'rinmaydi.
                </p>
              </CardContent>
              <CardFooter className="border-t bg-muted/20 px-6 py-4">
                <Button type="button" onClick={saveAiSettings} disabled={aiSaving} className="gap-2">
                  {aiSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  {aiSaving ? "Tekshirilmoqda..." : "Saqlash va tekshirish"}
                </Button>
              </CardFooter>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
