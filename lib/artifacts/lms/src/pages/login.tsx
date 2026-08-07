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
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Loader2, AlertCircle, ArrowLeft, Eye, EyeOff, Sun, Moon } from "lucide-react";
import { Link } from "wouter";
import { useTheme } from "@/components/theme-provider";

const formSchema = z.object({
  username: z.string().min(1, "Foydalanuvchi nomi kiritilishi shart"),
  password: z.string().min(1, "Parol kiritilishi shart"),
});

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
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden bg-gradient-to-br from-background via-primary/5 to-background">
      {/* Animated background orbs */}
      <div className="absolute top-[-15%] left-[-10%] w-[50%] h-[50%] bg-primary/10 blur-[120px] rounded-full animate-pulse" />
      <div className="absolute bottom-[-15%] right-[-10%] w-[50%] h-[50%] bg-indigo-500/10 blur-[120px] rounded-full animate-pulse" style={{ animationDelay: "1.5s" }} />
      <div className="absolute top-[40%] left-[60%] w-[30%] h-[30%] bg-purple-500/5 blur-[100px] rounded-full animate-pulse" style={{ animationDelay: "3s" }} />

      {/* Back button */}
      <Link href="/" className="absolute top-6 left-6 z-20">
        <Button variant="ghost" size="sm" className="gap-2 text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" />
          Orqaga
        </Button>
      </Link>

      {/* Theme toggle */}
      <div className="absolute top-6 right-6 z-20">
        <Button
          variant="ghost"
          size="icon"
          className="h-9 w-9 text-muted-foreground hover:text-foreground"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          aria-label="Rejimni almashtirish"
        >
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </Button>
      </div>

      <Card className="w-full max-w-md shadow-2xl border-border bg-card/60 backdrop-blur-xl z-10 relative">
        <CardHeader className="space-y-3 pb-6 pt-8">
          <div className="flex justify-center mb-4">
            <Link href="/" className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-indigo-600 text-primary-foreground font-serif font-bold text-2xl shadow-lg shadow-primary/30">
                E
              </div>
              <span className="font-serif font-bold text-2xl tracking-tight text-foreground">EduPro</span>
            </Link>
          </div>
          <CardTitle className="text-2xl text-center font-serif text-foreground">Xush kelibsiz</CardTitle>
          <CardDescription className="text-center text-muted-foreground">
            Hisobingizga kirish uchun ma'lumotlarni kiriting
          </CardDescription>
        </CardHeader>

        <CardContent className="pb-6">
          {errorMsg && (
            <Alert variant="destructive" className="mb-6">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{errorMsg}</AlertDescription>
            </Alert>
          )}

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
              <FormField
                control={form.control}
                name="username"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Foydalanuvchi nomi</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="Foydalanuvchi nomini kiriting"
                        className="h-11"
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
                          className="h-11 pr-11"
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
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                          tabIndex={-1}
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
                className="w-full h-11 text-base mt-2"
                disabled={loginMutation.isPending}
              >
                {loginMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Kirilmoqda...
                  </>
                ) : (
                  "Kirish"
                )}
              </Button>
            </form>
          </Form>
        </CardContent>

        <CardFooter className="justify-center border-t py-4 text-sm text-muted-foreground">
          Yordam kerakmi? Ma'muriyat bilan bog'laning.
        </CardFooter>
      </Card>
    </div>
  );
}
