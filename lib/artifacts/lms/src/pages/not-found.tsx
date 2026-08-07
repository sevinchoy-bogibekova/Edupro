import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Home, ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-50 p-6">
      {/* Animated 404 illustration */}
      <div className="relative mb-8 select-none">
        <div className="text-[9rem] font-black text-transparent bg-clip-text bg-gradient-to-br from-blue-600 to-indigo-600 leading-none tracking-tighter animate-in fade-in slide-in-from-bottom-4 duration-700">
          404
        </div>

        {/* Floating circles decoration */}
        <div className="absolute -top-4 -left-8 w-16 h-16 rounded-full bg-blue-200/60 blur-sm" style={{ animation: "float 3s ease-in-out infinite" }} />
        <div className="absolute -bottom-2 -right-6 w-10 h-10 rounded-full bg-indigo-200/60 blur-sm" style={{ animation: "float 4s ease-in-out infinite 1s" }} />
        <div className="absolute top-8 right-0 w-6 h-6 rounded-full bg-purple-300/60 blur-sm" style={{ animation: "float 5s ease-in-out infinite 2s" }} />

        {/* Sad face SVG */}
        <div className="flex justify-center -mt-4 animate-in fade-in slide-in-from-bottom-4 duration-700 delay-150">
          <svg viewBox="0 0 120 120" width="120" height="120" fill="none" xmlns="http://www.w3.org/2000/svg">
            {/* Planet */}
            <circle cx="60" cy="60" r="44" fill="url(#planetGrad)" />
            <ellipse cx="60" cy="60" rx="60" ry="14" fill="none" stroke="#6366f1" strokeWidth="4" strokeDasharray="8 4" opacity="0.5" />
            {/* Eyes */}
            <circle cx="46" cy="52" r="5" fill="#312e81" />
            <circle cx="74" cy="52" r="5" fill="#312e81" />
            {/* Sad mouth */}
            <path d="M46 72 Q60 64 74 72" stroke="#312e81" strokeWidth="3.5" strokeLinecap="round" fill="none" />
            {/* Stars */}
            <circle cx="15" cy="20" r="2" fill="#6366f1" opacity="0.6" />
            <circle cx="105" cy="30" r="2.5" fill="#818cf8" opacity="0.5" />
            <circle cx="100" cy="90" r="1.5" fill="#6366f1" opacity="0.4" />
            <circle cx="20" cy="95" r="2" fill="#818cf8" opacity="0.5" />
            <defs>
              <radialGradient id="planetGrad" cx="40%" cy="35%">
                <stop offset="0%" stopColor="#a5b4fc" />
                <stop offset="100%" stopColor="#4f46e5" />
              </radialGradient>
            </defs>
          </svg>
        </div>
      </div>

      {/* Text */}
      <div className="text-center max-w-sm animate-in fade-in slide-in-from-bottom-4 duration-700 delay-300">
        <h1 className="text-3xl font-bold text-slate-800 mb-3 font-serif">
          Sahifa topilmadi
        </h1>
        <p className="text-slate-500 text-base leading-relaxed mb-8">
          Siz qidirayotgan sahifa mavjud emas, ko'chirilgan yoki vaqtincha o'chirilgan bo'lishi mumkin.
        </p>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Button asChild className="gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 shadow-lg shadow-blue-500/25">
            <Link href="/">
              <Home className="h-4 w-4" />
              Bosh sahifaga qaytish
            </Link>
          </Button>
          <Button variant="outline" className="gap-2 border-slate-300 text-slate-600 hover:bg-slate-100" onClick={() => window.history.back()}>
            <ArrowLeft className="h-4 w-4" />
            Orqaga
          </Button>
        </div>
      </div>

      {/* Floating animation keyframes */}
      <style>{`
        @keyframes float {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-12px); }
        }
      `}</style>
    </div>
  );
}
