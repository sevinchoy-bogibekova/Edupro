import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Download, Smartphone, Share2, Plus, CheckCircle2, QrCode } from "lucide-react";
import { cn } from "@/lib/utils";

/** APK fayl manzili — public/downloads/edupro.apk */
export const APK_URL = `${import.meta.env.BASE_URL}downloads/edupro.apk`.replace(
  /([^:])\/{2,}/g,
  "$1/",
);

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type ApkState = "checking" | "available" | "missing";

/**
 * Ilovani o'rnatish (PWA) va APK yuklab olish holatini boshqaruvchi hook.
 * - `canInstall` — brauzer o'rnatishni taklif qila oladi (Chrome/Edge, Android)
 * - `isStandalone` — sayt allaqachon ilova sifatida ochilgan
 * - `isIOS` — iPhone/iPad uchun qo'lda o'rnatish yo'riqnomasi kerak
 * - `apkState` — public/downloads/edupro.apk mavjudligi
 */
export function useInstallApp() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [apkState, setApkState] = useState<ApkState>("checking");

  useEffect(() => {
    const nativeApp = Boolean(
      (
        window as unknown as {
          Capacitor?: { isNativePlatform?: () => boolean };
        }
      ).Capacitor?.isNativePlatform?.(),
    );
    const standalone =
      nativeApp ||
      window.matchMedia("(display-mode: standalone)").matches ||
      // iOS Safari
      (navigator as unknown as { standalone?: boolean }).standalone === true;

    setIsStandalone(standalone);
    setIsIOS(/iPad|iPhone|iPod/.test(navigator.userAgent));

    const onPrompt = (event: Event) => {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
    };

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    // APK fayl mavjudligini aniqlash.
    // 1) Backend API — fayl bor-yo'qligini biladi (fayl yo'q bo'lsa ham 200).
    // 2) API ishlamasa (PWA/APK ichida yoki server vaqtincha o'chiq bo'lsa) —
    //    faylni to'g'ridan-to'g'ri HEAD so'rovi bilan tekshiramiz.
    // Shu tufayli APK mavjud bo'lsa, tugma "tayyorlanmoqda"da qotib qolmaydi.
    let cancelled = false;
    const detectApk = async () => {
      try {
        const res = await fetch("/api/app/android");
        if (res.ok) {
          const data = await res.json();
          if (cancelled) return;
          if (data?.available) {
            setApkState("available");
            return;
          }
        }
      } catch {
        // API mavjud emas — quyidagi HEAD tekshiruviga o'tamiz
      }
      try {
        const head = await fetch(APK_URL, { method: "HEAD" });
        if (!cancelled) setApkState(head.ok ? "available" : "missing");
      } catch {
        if (!cancelled) setApkState("missing");
      }
    };
    detectApk();

    return () => {
      cancelled = true;
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    if (!deferred) return false;
    await deferred.prompt();
    const choice = await deferred.userChoice;
    setDeferred(null);
    if (choice.outcome === "accepted") setInstalled(true);
    return choice.outcome === "accepted";
  }, [deferred]);

  return {
    canInstall: Boolean(deferred),
    isInstalled: installed || isStandalone,
    isIOS,
    apkState,
    apkUrl: APK_URL,
    install,
  };
}

/**
 * Ikkita asosiy tugma: "Ilova sifatida o'rnatish" va "APK yuklab olish".
 * `size` bilan sahifaga moslashtiriladi.
 */
export function InstallAppButtons({ className }: { className?: string }) {
  const { canInstall, isInstalled, apkState, apkUrl, install } = useInstallApp();
  const [help, setHelp] = useState(false);

  if (isInstalled && apkState !== "available") {
    return (
      <Badge variant="secondary" className={cn("gap-1.5 py-1.5", className)}>
        <CheckCircle2 className="h-3.5 w-3.5" /> Ilova o'rnatilgan
      </Badge>
    );
  }

  const handleClick = async () => {
    if (!canInstall) {
      setHelp(true);
      return;
    }
    await install();
  };

  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex flex-wrap items-center gap-2">
        {!isInstalled && (
          <Button onClick={handleClick} className="gap-2">
            <Smartphone className="h-4 w-4" />
            Ilova sifatida o'rnatish
          </Button>
        )}
        {apkState === "available" && (
          <Button asChild variant={isInstalled ? "default" : "outline"} className="gap-2">
            <a href={apkUrl} download="EduPro.apk">
              <Download className="h-4 w-4" />
              APK yuklab olish
            </a>
          </Button>
        )}
      </div>
      {help && !canInstall && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          Brauzer o'rnatish oynasini ochmadi. Chrome menyusi (⋮) →{" "}
          <span className="font-medium text-foreground">«Ilovani o'rnatish»</span>{" "}
          yoki <span className="font-medium text-foreground">«Bosh ekranga qo'shish»</span>.
        </p>
      )}
    </div>
  );
}

/**
 * Ilova ichidagi (layout header) kichik o'rnatish tugmasi.
 * Faqat o'rnatish mumkin bo'lganda yoki APK mavjud bo'lganda ko'rinadi.
 */
export function InstallAppHeaderButton() {
  const { canInstall, apkState, apkUrl, isInstalled, install } = useInstallApp();

  if (isInstalled) return null;

  if (canInstall) {
    return (
      <Button
        variant="ghost"
        size="icon"
        onClick={install}
        aria-label="Ilova sifatida o'rnatish"
        title="Ilova sifatida o'rnatish"
      >
        <Download className="h-5 w-5" />
      </Button>
    );
  }

  if (apkState === "available") {
    return (
      <Button variant="ghost" size="icon" asChild>
        <a href={apkUrl} download="EduPro.apk" aria-label="APK yuklab olish" title="APK yuklab olish">
          <Download className="h-5 w-5" />
        </a>
      </Button>
    );
  }

  return null;
}

/**
 * Landing sahifadagi "EduPro ilovasi" bo'limi.
 * Android uchun PWA/APK, iPhone uchun Safari yo'riqnomasi.
 */
export function InstallAppSection({ id = "ilova" }: { id?: string }) {
  const { canInstall, isInstalled, apkState, apkUrl, install } = useInstallApp();
  const [help, setHelp] = useState(false);

  const handleInstall = async () => {
    if (!canInstall) {
      setHelp(true);
      return;
    }
    await install();
  };

  return (
    <section id={id} className="border-b scroll-mt-14">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-24 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          <div>
            <span className="inline-flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
              <span className="h-px w-6 bg-primary/40" aria-hidden />
              Mobil ilova
            </span>
            <h2 className="mt-4 font-sans text-3xl font-semibold tracking-tight md:text-4xl">
              EduPro — telefoningizda
            </h2>
            <p className="mt-4 max-w-md text-base leading-relaxed text-muted-foreground">
              Ilovani o'rnatib, to'g'ridan-to'g'ri bosh ekrandan oching. Brauzer
              manzil satri yo'q, tezroq ishlaydi va internet sekin bo'lganda ham
              ochiladi.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-2">
              {isInstalled ? (
                <Badge variant="secondary" className="gap-1.5 py-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Ilova o'rnatilgan
                </Badge>
              ) : (
                <Button onClick={handleInstall} className="gap-2">
                  <Smartphone className="h-4 w-4" />
                  Ilova sifatida o'rnatish
                </Button>
              )}

              {!isInstalled &&
                (apkState === "available" ? (
                  <Button asChild variant="outline" className="gap-2">
                    <a href={apkUrl} download="EduPro.apk">
                      <Download className="h-4 w-4" />
                      APK yuklab olish
                    </a>
                  </Button>
                ) : (
                  <Button variant="outline" disabled className="gap-2">
                    <Download className="h-4 w-4" />
                    APK tayyorlanmoqda
                  </Button>
                ))}
            </div>

            {(!canInstall && !isInstalled) || help ? (
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                O'rnatish oynasi chiqmasa: brauzer menyusidan{" "}
                <span className="font-medium text-foreground">
                  «Ilovani o'rnatish» / «Bosh ekranga qo'shish»
                </span>{" "}
                bandini tanlang. Sayt HTTPS'da ochilgan bo'lishi shart.
              </p>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {/* Android */}
            <div className="rounded-lg border bg-card p-5">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Smartphone className="h-4 w-4 text-primary" /> Android
              </div>
              <ol className="mt-4 space-y-3 text-sm text-muted-foreground">
                <li className="flex gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">1</span>
                  «Ilova sifatida o'rnatish» tugmasini bosing
                </li>
                <li className="flex gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">2</span>
                  Chiqqan oynada «O'rnatish»ni tasdiqlang
                </li>
                <li className="flex gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">3</span>
                  Ikonka bosh ekranda paydo bo'ladi
                </li>
              </ol>
              <p className="mt-4 border-t pt-3 text-xs text-muted-foreground">
                APK faylni qo'lda o'rnatish ham mumkin — yuqoridagi
                «APK yuklab olish» tugmasi orqali.
              </p>
            </div>

            {/* iPhone */}
            <div className="rounded-lg border bg-card p-5">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Share2 className="h-4 w-4 text-primary" /> iPhone / iPad
              </div>
              <ol className="mt-4 space-y-3 text-sm text-muted-foreground">
                <li className="flex gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">1</span>
                  Sahifani <span className="font-medium text-foreground">Safari</span> da oching
                </li>
                <li className="flex gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">2</span>
                  Pastdagi <Share2 className="inline h-3.5 w-3.5" /> «Ulashish» tugmasini bosing
                </li>
                <li className="flex gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">3</span>
                  <span className="inline-flex flex-wrap items-center gap-1">
                    <Plus className="inline h-3.5 w-3.5" /> «Bosh ekranga qo'shish»
                  </span>
                </li>
              </ol>
              <p className="mt-4 border-t pt-3 text-xs text-muted-foreground">
                iPhone uchun APK format ishlamaydi — faqat shu usul.
              </p>
            </div>

            {/* QR (desktop uchun) */}
            <div className="rounded-lg border bg-muted/30 p-5 sm:col-span-2">
              <div className="flex items-start gap-3">
                <QrCode className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <div>
                  <p className="text-sm font-medium">Telefoningizda ochish</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    Kompyuterda turibsizmi? Shu sahifa manzilini telefonda oching
                    yoki brauzerdagi QR-kod orqali skanerlang — so'ng yuqoridagi
                    tugmalardan foydalaning.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
