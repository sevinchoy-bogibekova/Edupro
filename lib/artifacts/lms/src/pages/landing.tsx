import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { useGetPublicStats, useGetPublicTopStudents } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Trophy, Users, BookOpen, GraduationCap, ArrowRight, Sun, Moon, Medal, Star, Zap } from "lucide-react";
import { useTheme } from "@/components/theme-provider";

export default function LandingPage() {
  const { theme, setTheme } = useTheme();
  const { data: stats, isLoading: statsLoading } = useGetPublicStats();
  const { data: topStudents, isLoading: studentsLoading } = useGetPublicTopStudents();

  const getRankStyle = (idx: number) => {
    if (idx === 0) return { bg: "from-yellow-400 to-amber-500", text: "text-white", badge: "bg-yellow-400 text-yellow-900", icon: <Trophy className="h-4 w-4" /> };
    if (idx === 1) return { bg: "from-slate-400 to-slate-500", text: "text-white", badge: "bg-slate-300 text-slate-800", icon: <Medal className="h-4 w-4" /> };
    if (idx === 2) return { bg: "from-orange-400 to-amber-600", text: "text-white", badge: "bg-orange-300 text-orange-900", icon: <Medal className="h-4 w-4" /> };
    return { bg: "from-primary/80 to-primary", text: "text-white", badge: "bg-muted text-muted-foreground", icon: <Star className="h-3.5 w-3.5" /> };
  };

  return (
    <div className="min-h-screen bg-background flex flex-col overflow-x-hidden">
      {/* ── Header ── */}
      <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-md border-b">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground font-serif font-bold text-xl">E</div>
            <span className="font-serif font-bold text-xl tracking-tight">EduPro</span>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" className="h-9 w-9"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            <Button asChild size="sm" className="rounded-full px-5">
              <Link href="/login">Kirish</Link>
            </Button>
          </div>
        </div>
      </header>

      {/* ── Hero ── */}
      <section className="relative overflow-hidden py-20 md:py-28 lg:py-36">
        {/* Background blobs */}
        <div className="absolute -top-32 -left-32 h-[500px] w-[500px] rounded-full bg-primary/10 blur-[120px] -z-10" />
        <div className="absolute -bottom-32 -right-32 h-[500px] w-[500px] rounded-full bg-indigo-500/10 blur-[120px] -z-10" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-[600px] w-[600px] rounded-full bg-secondary/5 blur-[100px] -z-10" />

        {/* Decorative circles */}
        <svg className="absolute top-8 right-8 h-40 w-40 text-primary/10 -z-10 hidden lg:block" viewBox="0 0 160 160" fill="none">
          <circle cx="80" cy="80" r="79" stroke="currentColor" strokeWidth="1.5" strokeDasharray="6 4" />
          <circle cx="80" cy="80" r="55" stroke="currentColor" strokeWidth="1" strokeDasharray="3 6" />
        </svg>
        <svg className="absolute bottom-12 left-12 h-24 w-24 text-secondary/20 -z-10 hidden md:block" viewBox="0 0 100 100" fill="none">
          <circle cx="50" cy="50" r="49" stroke="currentColor" strokeWidth="2" strokeDasharray="5 5" />
        </svg>
        {/* Dot grid */}
        <div className="absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_70%_50%_at_50%_0%,black,transparent)]"
          style={{ backgroundImage: "radial-gradient(circle, hsl(var(--primary) / 0.4) 1.5px, transparent 1.5px)", backgroundSize: "24px 24px" }} />

        <div className="container mx-auto px-4">
          <div className="max-w-4xl mx-auto text-center">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 text-primary text-xs font-semibold uppercase tracking-widest mb-8">
              <Zap className="h-3.5 w-3.5" /> Ta'lim markazi
            </div>

            <h1 className="text-5xl md:text-7xl lg:text-8xl font-serif font-extrabold tracking-tight leading-[1.05] mb-6">
              <span className="bg-gradient-to-r from-primary via-indigo-500 to-secondary bg-clip-text text-transparent">
                O'QUVCHILAR
              </span>
              <br />
              <span className="text-foreground">REYTINGINI</span>
              <br />
              <span className="bg-gradient-to-r from-secondary via-orange-400 to-primary bg-clip-text text-transparent">
                KO'RING
              </span>
            </h1>

            <p className="text-lg md:text-xl text-muted-foreground mb-10 max-w-2xl mx-auto leading-relaxed">
              Baholar va davomat asosida hisoblanadigan real vaqt reytingi. O'quvchilar, ota-onalar va o'qituvchilar uchun.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-4">
              <Button size="lg" className="h-13 px-8 text-base rounded-full shadow-lg shadow-primary/25" asChild>
                <Link href="/login">Tizimga kirish <ArrowRight className="ml-2 h-4 w-4" /></Link>
              </Button>
              <Button size="lg" variant="outline" className="h-13 px-8 text-base rounded-full" asChild>
                <Link href="/leaderboard">To'liq reyting</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* ── Stats ── */}
      <section className="border-y bg-muted/20">
        <div className="container mx-auto px-4 py-10">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            {[
              { label: "O'quvchilar", value: stats?.totalStudents, icon: Users, color: "text-primary" },
              { label: "O'qituvchilar", value: stats?.totalTeachers, icon: GraduationCap, color: "text-indigo-500" },
              { label: "Faol guruhlar", value: stats?.totalGroups, icon: BookOpen, color: "text-secondary" },
              { label: "Bitiruvchilar", value: stats?.totalGraduates, icon: Trophy, color: "text-amber-500" },
            ].map((stat, i) => (
              <div key={i} className="text-center">
                <div className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-background border mb-3 ${stat.color}`}>
                  <stat.icon className="h-5 w-5" />
                </div>
                {statsLoading ? (
                  <Skeleton className="h-8 w-16 mb-1 mx-auto" />
                ) : (
                  <div className="text-3xl font-extrabold font-serif leading-none">{stat.value ?? 0}</div>
                )}
                <div className="text-sm text-muted-foreground mt-1">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Reyting ── */}
      <section className="py-20 relative overflow-hidden">
        {/* Background */}
        <div className="absolute inset-0 -z-10"
          style={{ backgroundImage: "repeating-linear-gradient(135deg, hsl(var(--primary) / 0.06) 0px, hsl(var(--primary) / 0.06) 1px, transparent 1px, transparent 14px)" }} />
        <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-primary/30 to-transparent" />
        <div className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-primary/30 to-transparent" />

        <div className="container mx-auto px-4">
          {/* Section title */}
          <div className="text-center mb-12">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-400 text-xs font-semibold uppercase tracking-widest mb-4">
              <Trophy className="h-3.5 w-3.5" /> Reyting jadvali
            </div>
            <h2 className="text-3xl md:text-5xl font-serif font-extrabold tracking-tight">
              <span className="bg-gradient-to-r from-primary to-indigo-500 bg-clip-text text-transparent">Eng yaxshi</span>{" "}
              o'quvchilar
            </h2>
            <p className="text-muted-foreground mt-3 text-base">Baholar (70%) va davomat (30%) asosida hisoblanadi</p>
          </div>

          {/* Leaderboard cards */}
          <div className="max-w-3xl mx-auto space-y-3">
            {studentsLoading ? (
              <div className="space-y-3">
                {[1, 2, 3, 4, 5].map(i => (
                  <Skeleton key={i} className="h-20 w-full rounded-2xl" />
                ))}
              </div>
            ) : !topStudents?.length ? (
              <div className="text-center py-16 text-muted-foreground">
                <Trophy className="h-12 w-12 mx-auto mb-4 opacity-20" />
                <p>Hozircha reyting ma'lumotlari yo'q.</p>
              </div>
            ) : (
              topStudents.slice(0, 5).map((student, idx) => {
                const style = getRankStyle(idx);
                return (
                  <div
                    key={student.studentId}
                    className={`relative flex items-center gap-4 p-4 rounded-2xl border bg-card shadow-sm hover:shadow-md transition-all
                      ${idx === 0 ? "ring-2 ring-yellow-400/40 dark:ring-yellow-500/30 shadow-yellow-100 dark:shadow-yellow-900/20" : ""}
                      ${idx === 1 ? "ring-1 ring-slate-300/50" : ""}
                    `}
                  >
                    {/* Rank badge */}
                    <div className={`shrink-0 w-12 h-12 rounded-xl bg-gradient-to-br ${style.bg} flex items-center justify-center flex-col gap-0.5 shadow-sm`}>
                      <span className="text-white opacity-80">{style.icon}</span>
                      <span className="text-white font-bold text-xs leading-none">#{idx + 1}</span>
                    </div>

                    {/* Avatar */}
                    <Avatar className={`h-12 w-12 border-2 ${idx === 0 ? "border-yellow-400" : idx === 1 ? "border-slate-400" : idx === 2 ? "border-orange-400" : "border-border"}`}>
                      <AvatarImage src={student.photoUrl || undefined} />
                      <AvatarFallback className="font-semibold">{student.firstName[0]}{student.lastName[0]}</AvatarFallback>
                    </Avatar>

                    {/* Name & group */}
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-base truncate">{student.firstName} {student.lastName}</div>
                      <div className="text-sm text-muted-foreground truncate">{student.groupName || "Guruh belgilanmagan"}</div>
                    </div>

                    {/* Score */}
                    <div className="shrink-0 text-right">
                      <div className={`text-2xl font-extrabold font-serif ${idx === 0 ? "text-yellow-500" : idx === 1 ? "text-slate-500" : idx === 2 ? "text-orange-500" : "text-primary"}`}>
                        {student.score.toFixed(1)}
                      </div>
                      <div className="text-[11px] text-muted-foreground">reyting balli</div>
                    </div>

                    {/* Gold glow for #1 */}
                    {idx === 0 && (
                      <div className="absolute inset-0 rounded-2xl bg-gradient-to-r from-yellow-400/5 to-amber-400/5 pointer-events-none" />
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="mt-10 text-center">
            <Button variant="outline" className="rounded-full px-8" asChild>
              <Link href="/leaderboard">To'liq reytingni ko'rish <ArrowRight className="ml-2 h-4 w-4" /></Link>
            </Button>
          </div>
        </div>
      </section>

      {/* ── Features strip ── */}
      <section className="border-t bg-muted/20 py-16">
        <div className="container mx-auto px-4">
          <div className="grid md:grid-cols-3 gap-8 max-w-4xl mx-auto">
            {[
              { icon: "📊", title: "Real vaqt baholar", desc: "O'qituvchilar qo'ygan baholarni darhol ko'ring" },
              { icon: "📅", title: "Davomat nazorati", desc: "Har kunlik davomat statistikasi va hisobotlar" },
              { icon: "🏆", title: "Reyting tizimi", desc: "Baholar va davomat asosida avtomatik reyting" },
            ].map((f, i) => (
              <div key={i} className="text-center p-6 rounded-2xl bg-card border hover:shadow-md transition-shadow">
                <div className="text-4xl mb-4">{f.icon}</div>
                <h3 className="font-semibold text-lg mb-2">{f.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section className="py-20 relative overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-gradient-to-br from-primary/5 via-background to-indigo-500/5" />
        <div className="container mx-auto px-4 text-center">
          <h2 className="text-3xl md:text-4xl font-serif font-extrabold mb-4">Hoziroq boshlang</h2>
          <p className="text-muted-foreground mb-8 max-w-lg mx-auto">
            O'quvchilar, o'qituvchilar va ota-onalar uchun yagona ta'lim platformasi
          </p>
          <Button size="lg" className="rounded-full px-10 shadow-lg shadow-primary/20" asChild>
            <Link href="/login">Tizimga kirish <ArrowRight className="ml-2 h-4 w-4" /></Link>
          </Button>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="border-t py-8 mt-auto">
        <div className="container mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground font-serif font-bold text-base">E</div>
            <span className="font-serif font-bold text-base tracking-tight">EduPro</span>
          </div>
          <div className="text-sm text-muted-foreground">
            &copy; {new Date().getFullYear()} EduPro Ta'lim Markazi. Barcha huquqlar himoyalangan.
          </div>
        </div>
      </footer>
    </div>
  );
}
