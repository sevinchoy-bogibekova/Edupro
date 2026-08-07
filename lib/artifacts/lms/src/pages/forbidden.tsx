import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Home, ShieldAlert } from "lucide-react";

export default function ForbiddenPage({ homeHref = "/" }: { homeHref?: string }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-slate-50 via-orange-50 to-rose-50 p-6">
      <div className="relative mb-8 select-none">
        <div className="text-[9rem] font-black text-transparent bg-clip-text bg-gradient-to-br from-orange-500 to-rose-600 leading-none tracking-tighter animate-in fade-in slide-in-from-bottom-4 duration-700">
          403
        </div>

        <div className="absolute -top-4 -left-8 w-16 h-16 rounded-full bg-orange-200/60 blur-sm" style={{ animation: "float 3s ease-in-out infinite" }} />
        <div className="absolute -bottom-2 -right-6 w-10 h-10 rounded-full bg-rose-200/60 blur-sm" style={{ animation: "float 4s ease-in-out infinite 1s" }} />

        <div className="flex justify-center -mt-4 animate-in fade-in slide-in-from-bottom-4 duration-700 delay-150">
          <div className="h-24 w-24 rounded-full bg-gradient-to-br from-orange-400 to-rose-500 flex items-center justify-center shadow-lg shadow-orange-500/30">
            <ShieldAlert className="h-12 w-12 text-white" />
          </div>
        </div>
      </div>

      <div className="text-center max-w-sm animate-in fade-in slide-in-from-bottom-4 duration-700 delay-300">
        <h1 className="text-3xl font-bold text-slate-800 mb-3 font-serif">
          Ruxsat yo'q
        </h1>
        <p className="text-slate-500 text-base leading-relaxed mb-8">
          Sizda bu sahifani ko'rish uchun ruxsat mavjud emas. Agar bu xato deb hisoblasangiz, ma'muriyat bilan bog'laning.
        </p>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Button asChild className="gap-2 bg-gradient-to-r from-orange-500 to-rose-600 hover:from-orange-600 hover:to-rose-700 shadow-lg shadow-orange-500/25">
            <Link href={homeHref}>
              <Home className="h-4 w-4" />
              Bosh sahifaga qaytish
            </Link>
          </Button>
        </div>
      </div>

      <style>{`
        @keyframes float {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-12px); }
        }
      `}</style>
    </div>
  );
}
