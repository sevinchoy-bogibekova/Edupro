import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Home, RotateCw, ServerCrash } from "lucide-react";

export default function ServerErrorPage({ detail }: { detail?: string }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-slate-50 via-red-50 to-slate-100 p-6">
      <div className="relative mb-8 select-none">
        <div className="text-[9rem] font-black text-transparent bg-clip-text bg-gradient-to-br from-red-600 to-slate-700 leading-none tracking-tighter animate-in fade-in slide-in-from-bottom-4 duration-700">
          500
        </div>

        <div className="absolute -top-4 -left-8 w-16 h-16 rounded-full bg-red-200/60 blur-sm" style={{ animation: "float 3s ease-in-out infinite" }} />
        <div className="absolute -bottom-2 -right-6 w-10 h-10 rounded-full bg-slate-300/60 blur-sm" style={{ animation: "float 4s ease-in-out infinite 1s" }} />

        <div className="flex justify-center -mt-4 animate-in fade-in slide-in-from-bottom-4 duration-700 delay-150">
          <div className="h-24 w-24 rounded-full bg-gradient-to-br from-red-500 to-slate-700 flex items-center justify-center shadow-lg shadow-red-500/30">
            <ServerCrash className="h-12 w-12 text-white" />
          </div>
        </div>
      </div>

      <div className="text-center max-w-sm animate-in fade-in slide-in-from-bottom-4 duration-700 delay-300">
        <h1 className="text-3xl font-bold text-slate-800 mb-3 font-serif">
          Server xatoligi
        </h1>
        <p className="text-slate-500 text-base leading-relaxed mb-4">
          Kutilmagan xatolik yuz berdi. Iltimos, sahifani qayta yuklang yoki keyinroq urinib ko'ring.
        </p>

        {detail ? (
          <p className="mb-8 rounded-lg bg-slate-100 px-3 py-2 font-mono text-xs leading-relaxed text-slate-600 break-words">
            {detail}
          </p>
        ) : null}

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Button className="gap-2 bg-gradient-to-r from-red-600 to-slate-700 hover:from-red-700 hover:to-slate-800 shadow-lg shadow-red-500/25" onClick={() => window.location.reload()}>
            <RotateCw className="h-4 w-4" />
            Qayta yuklash
          </Button>
          <Button asChild variant="outline" className="gap-2 border-slate-300 text-slate-600 hover:bg-slate-100">
            <Link href="/">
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
