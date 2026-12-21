import { useState, useRef } from "react";
import { useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useLogin, getGetMeQueryKey } from "@workspace/api-client-react";
import { useAuth } from "@/components/auth-provider";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, AlertCircle, ArrowLeft, Eye, EyeOff, Sun, Moon, BarChart3, CalendarCheck, Trophy } from "lucide-react";
import { Link } from "wouter";
import { useTheme } from "@/components/theme-provider";
import type { LucideIcon } from "lucide-react";

const formSchema = z.object({
  username: z.string().min(1, "Foydalanuvchi nomi kiritilishi shart"),
  password: z.string().min(1, "Parol kiritilishi shart"),
});

const POINTS: { icon: LucideIcon; title: string; desc: string }[] = [
  {
    icon: BarChart3,
    title: "Real vaqt baholar",
    desc: "Kiritilgan har bir baho tizimga darhol tushadi.",
  },
  {
    icon: CalendarCheck,
    title: "Davomat nazorati",
    desc: "Kunlik davomat avtomatik statistikaga aylanadi.",
  },
  {
    icon: Trophy,
    title: "Shaffof reyting",
    desc: "Baholar 70%, davomat 30% — formulasi ochiq.",
  },
];

export default function LoginPage() {
  const [, setLocation] = useLocation();
  const { setQueryUser } = useAuth();
  const { theme, setTheme } = useTheme();
  const queryClient = useQueryClient();
  const loginMutation = useLogin();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { username: "", password: "" },
  });

  const onSubmit = (values: z.infer<typeof formSchema>) => {
    if (loginMutation.isPending) return;
    setErrorMsg(null);
    loginMutation.mutate({ data: values }, {
      onSuccess: async (user) => {
        // Davom etayotgan /api/me so'rovlarini bekor qilamiz — ular
        // 401 bilan qaytib, yangi session ma'lumotini o'chirib qo'yishi mumkin.
        // await qilamiz — signal yuborilishini kutib, keyin user'ni o'rnatamiz.
        await queryClient.cancelQueries({ queryKey: getGetMeQueryKey() });
        setQueryUser(user as any);
        setLocation(`/${(user as any).role}`);
      },
      onError: (error: any) => {
        if (error?.status === 423) {
          setErrorMsg("Hisob juda ko'p muvaffaqiyatsiz urinishlar tufayli bloklangan. Admin bilan bog'laning.");
        } else if (error?.status === 401) {
          setErrorMsg("Foydalanuvchi nomi yoki parol noto'g'ri kiritildi.");
        } else {
          setErrorMsg("Kutilmagan xatolik yuz berdi. Qaytadan urinib ko'ring.");
        }
      }
    });
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      {/* ── Brand panel ── */}
      <aside className="relative hidden flex-col justify-between bg-primary p-10 text-primary-foreground lg:flex">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-background text-lg font-bold leading-none text-primary">
            E
          </span>
          <span className="text-lg font-bold tracking-tight">EduPro</span>
        </Link>

        <div className="max-w-md">
          <h1 className="font-sans text-3xl font-semibold leading-tight tracking-tight text-primary-foreground">
            Ta'lim markazingiz uchun shaffof baholash tizimi
          </h1>
          <ul className="mt-8 space-y-5">
            {POINTS.map((point) => (
              <li key={point.title} className="flex gap-3.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-primary-foreground/20 bg-primary-foreground/10">
                  <point.icon className="h-4 w-4" aria-hidden />
                </span>
                <span>
                  <span className="block text-sm font-medium">{point.title}</span>
                  <span className="mt-0.5 block text-sm text-primary-foreground/60">
                    {point.desc}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-primary-foreground/50">
          &copy; {new Date().getFullYear()} EduPro Ta'lim Markazi
        </p>
      </aside>

      {/* ── Form panel ── */}
      <main className="flex flex-col bg-background">
        <div className="flex items-center justify-between px-4 py-4 sm:px-8">
          <Button asChild variant="ghost" size="sm" className="gap-2 text-muted-foreground hover:text-foreground">
            <Link href="/">
              <ArrowLeft className="h-4 w-4" />
              Orqaga
            </Link>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="text-muted-foreground"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            aria-label="Rejimni almashtirish"
          >
            {theme === "dark" ? <Sun /> : <Moon />}
          </Button>
        </div>

        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-4 pb-16 sm:px-0">
          {/* Mobile logo */}
          <Link href="/" className="mb-10 flex items-center gap-2.5 lg:hidden">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-lg font-bold leading-none text-primary-foreground">
              E
            </span>
            <span className="text-lg font-bold tracking-tight">EduPro</span>
          </Link>

          <h2 className="font-sans text-2xl font-semibold tracking-tight">Xush kelibsiz</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Hisobingizga kirish uchun ma'lumotlarni kiriting
          </p>

          {errorMsg && (
            <Alert variant="destructive" className="mt-6">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{errorMsg}</AlertDescription>
            </Alert>
          )}

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="mt-8 space-y-5">
              <FormField
                control={form.control}
                name="username"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Foydalanuvchi nomi</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="Foydalanuvchi nomini kiriting"
                        autoComplete="username"
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            passwordRef.current?.focus();
                          }
                        }}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="password"
                render={({ field: { ref: fieldRef, ...fieldProps } }) => (
                  <FormItem>
                    <FormLabel>Parol</FormLabel>
                    <FormControl>
                      <div className="relative">
                        <Input
                          {...fieldProps}
                          ref={(node) => {
                            passwordRef.current = node;
                            if (typeof fieldRef === 'function') fieldRef(node);
                          }}
                          type={showPassword ? "text" : "password"}
                          placeholder="Parolni kiriting"
                          className="pr-10"
                          autoComplete="current-password"
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              form.handleSubmit(onSubmit)();
                            }
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                          tabIndex={-1}
                          aria-label={showPassword ? "Parolni yashirish" : "Parolni ko'rsatish"}
                        >
                          {showPassword
                            ? <EyeOff className="h-4 w-4" />
                            : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button
                type="submit"
                className="w-full font-medium"
                disabled={loginMutation.isPending}
              >
                {loginMutation.isPending ? (
                  <>
                    <Loader2 className="animate-spin" />
                    Kirilmoqda...
                  </>
                ) : (
                  "Kirish"
                )}
              </Button>
            </form>
          </Form>

          <p className="mt-10 text-center text-sm text-muted-foreground">
            Yordam kerakmi?{" "}
            <a
              href="https://t.me/sevinchbogibekova"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              Telegram orqali bog'laning
            </a>
            .
          </p>
        </div>
      </main>
    </div>
  );
}
