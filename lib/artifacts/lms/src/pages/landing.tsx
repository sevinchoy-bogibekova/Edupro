import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { useGetPublicStats, useGetPublicTopStudents } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  BarChart3,
  CalendarCheck,
  Trophy,
  ArrowRight,
  ArrowUpRight,
  Sun,
  Moon,
  GraduationCap,
  Users,
  UserRound,
  Send,
  Smartphone,
} from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import { InstallAppSection } from "@/components/install-app";
import type { LucideIcon } from "lucide-react";

const NAV_LINKS = [
  { href: "/leaderboard", label: "Reyting" },
  { href: "#afzalliklar", label: "Afzalliklar" },
  { href: "#ilova", label: "Ilova" },
];

const TELEGRAM_URL = "https://t.me/sevinchbogibekova";

const FEATURES: { icon: LucideIcon; title: string; desc: string }[] = [
  {
    icon: BarChart3,
    title: "Real vaqt baholar",
    desc: "O'qituvchi kiritgan har bir baho tizimga darhol tushadi — ota-ona hech qanday kechikishsiz o'z farzandi natijalarini kuzatib boradi.",
  },
  {
    icon: CalendarCheck,
    title: "Davomat nazorati",
    desc: "Kunlik davomat yozuvlari avtomatik statistikaga aylanadi. Sababsiz qoldirilgan darslar haqida xabarnoma yuboriladi.",
  },
  {
    icon: Trophy,
    title: "Shaffof reyting",
    desc: "Reyting formulasi ochiq: baholar 70%, davomat 30%. Hech qanday subyektiv baho yo'q — faqat raqamlar gapiradi.",
  },
];

const AUDIENCES: { icon: LucideIcon; title: string; desc: string }[] = [
  {
    icon: UserRound,
    title: "O'quvchilar",
    desc: "O'z reytingini, progressini va dars jadvalini bir joyda kuzatadi.",
  },
  {
    icon: GraduationCap,
    title: "O'qituvchilar",
    desc: "Baholar va davomatni bir necha soniyada kiritadi, guruhlarni boshqaradi.",
  },
  {
    icon: Users,
    title: "Ota-onalar",
    desc: "Farzandi natijalari, davomati va to'lovlarini shaffof ko'radi.",
  },
];

const STATS: {
  key: string;
  label: string;
  get: (s: {
    totalStudents?: number;
    totalTeachers?: number;
    totalGroups?: number;
    totalGraduates?: number;
  }) => number | undefined;
}[] = [
  { key: "students", label: "O'quvchilar", get: (s) => s.totalStudents },
  { key: "teachers", label: "O'qituvchilar", get: (s) => s.totalTeachers },
  { key: "groups", label: "Guruhlar", get: (s) => s.totalGroups },
  { key: "graduates", label: "Bitiruvchilar", get: (s) => s.totalGraduates },
];

function Eyebrow({ children }: { children: string }) {
  return (
    <span className="inline-flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
      <span className="h-px w-6 bg-primary/40" aria-hidden />
      {children}
    </span>
  );
}

function RankMedal({ rank }: { rank: number }) {
  if (rank > 3) return null;
  const colors = ["text-amber-500", "text-slate-400", "text-orange-500"];
  return <Trophy className={`h-3.5 w-3.5 ${colors[rank - 1]}`} aria-hidden />;
}

export default function LandingPage() {
  const { theme, setTheme } = useTheme();
  const { data: stats, isLoading: statsLoading } = useGetPublicStats();
  const { data: topStudents, isLoading: studentsLoading } = useGetPublicTopStudents();

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col overflow-x-hidden">
      {/* ── Header ── */}
      <header className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-lg font-bold leading-none text-primary-foreground">
              E
            </span>
            <span className="text-lg font-bold tracking-tight">EduPro</span>
          </Link>

          <nav className="hidden items-center gap-7 md:flex">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                className="text-sm text-muted-foreground transition-colors hover:text-foreground"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="text-muted-foreground"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              aria-label="Rejimni almashtirish"
            >
              {theme === "dark" ? <Sun /> : <Moon />}
            </Button>
            <Button asChild size="sm">
              <Link href="/login">Kirish</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* ── Hero ── */}
        <section className="border-b">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-24 lg:px-8">
            <div className="max-w-3xl">
              <Eyebrow>EduPro ta'lim platformasi</Eyebrow>
              <h1 className="mt-5 font-sans text-4xl font-semibold leading-[1.12] tracking-tight md:text-5xl lg:text-[3.4rem]">
                O'quvchilar reytingi —{" "}
                <span className="text-primary">berilgan mehnatga</span>{" "}
                qarab hisoblanadi.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground md:text-lg">
                EduPro — ta'lim markazlari uchun yagona raqamli platforma.
                Baholar, davomat va reyting bir tizimda: o'quvchilar,
                o'qituvchilar va ota-onalar uchun to'liq shaffoflik.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button asChild size="lg" className="font-medium">
                  <Link href="/login">
                    Tizimga kirish
                    <ArrowRight className="ml-1 h-4 w-4" />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="ghost" className="text-foreground">
                  <Link href="/leaderboard">
                    Reytingni ko'rish
                    <ArrowUpRight />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline" className="gap-2">
                  <a href="#ilova">
                    <Smartphone className="h-4 w-4" />
                    Ilovani olish
                  </a>
                </Button>
              </div>

              <p className="mt-4 text-xs text-muted-foreground">
                Android va iPhone uchun — brauzerdan o'rnatiladi, Play Market shart emas.
              </p>
            </div>
          </div>
        </section>

        {/* ── Platforma haqida ── */}
        <section className="border-b">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16 lg:px-8">
            <div>
              <Eyebrow>Platforma haqida</Eyebrow>
              <h2 className="mt-4 font-sans text-3xl font-semibold tracking-tight md:text-4xl">
                EduPro nima?
              </h2>
            </div>
            <div className="max-w-xl">
              <p className="text-base leading-relaxed text-muted-foreground md:text-lg">
                EduPro ta'lim markazlarining kundalik ishini raqamlashtiradi:
                baholash, davomat, reyting va to'lovlarni bitta tizimda
                birlashtiradi. Qog'oz jurnallar va chalkash jadvallar o'rniga —
                real vaqtda yangilanadigan aniq ma'lumot.
              </p>
              <ul className="mt-8 divide-y">
                {AUDIENCES.map((a) => (
                  <li key={a.title} className="flex items-start gap-3.5 py-3.5">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border bg-muted/50 text-primary">
                      <a.icon className="h-4 w-4" aria-hidden />
                    </span>
                    <span>
                      <span className="block text-sm font-medium">{a.title}</span>
                      <span className="mt-0.5 block text-sm leading-relaxed text-muted-foreground">
                        {a.desc}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ── Features ── */}
        <section id="afzalliklar" className="border-b scroll-mt-14">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-24 lg:px-8">
            <div className="max-w-xl">
              <Eyebrow>Afzalliklar</Eyebrow>
              <h2 className="mt-4 font-sans text-3xl font-semibold tracking-tight md:text-4xl">
                Nega EduPro?
              </h2>
              <p className="mt-4 text-base leading-relaxed text-muted-foreground">
                Uchta ustun — baholar, davomat va reyting — bir tizimda
                birlashtirilgan. Natija: baholash jarayonida adolat va
                ota-onalar tomonida to'liq shaffoflik.
              </p>
            </div>

            <div className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
              {FEATURES.map((feature) => (
                <div key={feature.title} className="max-w-sm">
                  <span className="flex h-9 w-9 items-center justify-center rounded-md border bg-muted/50 text-primary">
                    <feature.icon className="h-4.5 w-4.5" aria-hidden />
                  </span>
                  <h3 className="mt-4 font-sans text-base font-semibold tracking-tight">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {feature.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Leaderboard ── */}
        <section className="border-b">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-24 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-xl">
                <Eyebrow>Reyting jadvali</Eyebrow>
                <h2 className="mt-4 font-sans text-3xl font-semibold tracking-tight md:text-4xl">
                  Eng yaxshi o'quvchilar
                </h2>
                <p className="mt-4 text-base leading-relaxed text-muted-foreground">
                  Baholar (70%) va davomat (30%) asosida har hafta
                  yangilanib boriladi.
                </p>
              </div>
              <Button asChild variant="outline" className="font-medium">
                <Link href="/leaderboard">
                  To'liq reyting
                  <ArrowUpRight />
                </Link>
              </Button>
            </div>

            <div className="mt-10 overflow-hidden rounded-lg border bg-card">
              {/* Column header */}
              <div className="hidden grid-cols-[3rem_1fr_9rem_5rem] items-center gap-4 border-b bg-muted/40 px-5 py-2.5 text-xs font-medium uppercase tracking-wide text-muted-foreground sm:grid">
                <span className="text-right">O'rin</span>
                <span>O'quvchi</span>
                <span>Guruh</span>
                <span className="text-right">Ball</span>
              </div>

              {studentsLoading ? (
                <div className="space-y-0">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="flex items-center gap-4 border-b px-5 py-4 last:border-b-0">
                      <Skeleton className="h-4 w-5" />
                      <Skeleton className="h-10 w-10 rounded-full" />
                      <Skeleton className="h-4 flex-1" />
                      <Skeleton className="h-4 w-12" />
                    </div>
                  ))}
                </div>
              ) : !topStudents?.length ? (
                <div className="flex flex-col items-center gap-3 py-16">
                  <Trophy className="h-8 w-8 text-muted-foreground/40" aria-hidden />
                  <p className="text-sm text-muted-foreground">
                    Hozircha reyting ma'lumotlari yo'q.
                  </p>
                </div>
              ) : (
                <ol className="divide-y">
                  {topStudents.slice(0, 5).map((student, idx) => (
                    <li
                      key={student.studentId}
                      className={`grid grid-cols-[2rem_1fr_auto] items-center gap-4 px-5 py-4 sm:grid-cols-[3rem_1fr_9rem_5rem] ${
                        idx === 0 ? "bg-secondary/20" : ""
                      }`}
                    >
                      <div className="flex items-center justify-end gap-1.5 text-sm tabular-nums text-muted-foreground">
                        <RankMedal rank={idx + 1} />
                        <span>{idx + 1}</span>
                      </div>

                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar className={`h-10 w-10 border ${idx === 0 ? "border-amber-400" : "border-border"}`}>
                          <AvatarImage src={student.photoUrl || undefined} />
                          <AvatarFallback className="text-xs font-medium">
                            {student.firstName[0]}
                            {student.lastName[0]}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium">
                            {student.firstName} {student.lastName}
                          </div>
                          <div className="truncate text-xs text-muted-foreground sm:hidden">
                            {student.groupName || "Guruh belgilanmagan"}
                          </div>
                        </div>
                      </div>

                      <div className="hidden truncate text-sm text-muted-foreground sm:block">
                        {student.groupName || "Guruh belgilanmagan"}
                      </div>

                      <div className="text-right text-lg font-semibold tabular-nums tracking-tight">
                        {student.score.toFixed(1)}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            {/* O'quv markazi ma'lumotlari */}
            <div className="mt-12">
              <Eyebrow>O'quv markazi</Eyebrow>
              <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border md:grid-cols-4">
                {STATS.map((stat) => {
                  const value = stats ? stat.get(stats) : undefined;
                  return (
                    <div key={stat.key} className="bg-card px-6 py-7">
                      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        {stat.label}
                      </dt>
                      <dd className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">
                        {statsLoading || value === undefined ? (
                          <Skeleton className="h-8 w-14" />
                        ) : (
                          value.toLocaleString("ru-RU")
                        )}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </div>
          </div>
        </section>

        {/* ── Mobil ilova ── */}
        <InstallAppSection />

        {/* ── CTA ── */}
        <section className="bg-primary text-primary-foreground">
          <div className="mx-auto max-w-6xl px-4 py-16 text-center sm:px-6 md:py-20 lg:px-8">
            <h2 className="mx-auto max-w-2xl font-sans text-3xl font-semibold tracking-tight text-primary-foreground md:text-4xl">
              O'z markazingiz uchun EduPro'ni boshlang
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-primary-foreground/70 md:text-base">
              O'quvchilar, o'qituvchilar va ota-onalar uchun yagona
              platforma. Bir necha daqiqada ro'yxatdan o'ting.
            </p>
            <div className="mt-8">
              <Button
                asChild
                size="lg"
                className="bg-background font-medium text-primary hover:bg-background/90"
              >
                <Link href="/login">
                  Tizimga kirish
                  <ArrowRight className="ml-1 h-4 w-4" />
                </Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      {/* ── Footer ── */}
      <footer>
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-10 py-12 md:flex-row md:justify-between">
            <div className="max-w-xs">
              <Link href="/" className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-lg font-bold leading-none text-primary-foreground">
                  E
                </span>
                <span className="text-lg font-bold tracking-tight">EduPro</span>
              </Link>
              <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                Ta'lim markazlari uchun baholash, davomat va reyting
                platformasi.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-10 sm:gap-16">
              <div>
                <h3 className="font-sans text-xs font-semibold uppercase tracking-wide text-foreground">
                  Platforma
                </h3>
                <ul className="mt-4 space-y-3">
                  {NAV_LINKS.map((link) => (
                    <li key={link.label}>
                      <Link
                        href={link.href}
                        className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="font-sans text-xs font-semibold uppercase tracking-wide text-foreground">
                  Kirish
                </h3>
                <ul className="mt-4 space-y-3">
                  <li>
                    <Link
                      href="/login"
                      className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                    >
                      Tizimga kirish
                    </Link>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="flex flex-col items-center justify-between gap-3 border-t py-6 text-xs text-muted-foreground sm:flex-row">
            <span>
              &copy; {new Date().getFullYear()} EduPro Ta'lim Markazi
            </span>
            <span>Barcha huquqlar himoyalangan</span>
          </div>
        </div>
      </footer>

      {/* ── Fixed contact button ── */}
      <a
        href={TELEGRAM_URL}
        target="_blank"
        rel="noreferrer"
        className="fixed bottom-5 right-5 z-40 inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground shadow-lg transition-colors hover:bg-primary/90 sm:bottom-6 sm:right-6"
        aria-label="Telegram orqali bog'lanish"
      >
        <Send className="h-4 w-4" aria-hidden />
        Bog'lanish
      </a>
    </div>
  );
}
