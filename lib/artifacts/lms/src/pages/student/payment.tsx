import { useListPayments } from "@workspace/api-client-react";
import { useAuth } from "@/components/auth-provider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CreditCard, CheckCircle2, Clock, AlertCircle, ShieldOff, CalendarClock } from "lucide-react";
import { format } from "date-fns";
import { Progress } from "@/components/ui/progress";
import { formatMonth, paidAmountOf, remainingOf } from "@/lib/payment-utils";

const statusConfig: Record<string, { label: string; className: string; icon: React.ElementType }> = {
  paid:     { label: "To'landi",                 className: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",       icon: CheckCircle2 },
  unpaid:   { label: "To'lanmagan",              className: "bg-destructive/10 text-destructive",                                         icon: AlertCircle  },
  partial:  { label: "Qisman to'landi",          className: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-500",   icon: Clock        },
  exempt:   { label: "Bu oyda to'lov shart emas", className: "bg-slate-100 text-slate-700 dark:bg-slate-800/60 dark:text-slate-300",      icon: ShieldOff    },
  deferred: { label: "1 oy qarzdor qoldi",        className: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",           icon: CalendarClock },
};

function formatMoney(amount: number | null | undefined) {
  if (!amount) return "0";
  return amount.toLocaleString("uz-UZ");
}

export default function StudentPaymentPage() {
  const { user } = useAuth();
  const { data: payments = [], isLoading } = useListPayments(
    user?.profileId ? { studentId: String(user.profileId) as any } : undefined,
  );

  const totalAmount   = payments.reduce((s, p) => s + (p.amount ?? 0), 0);
  const paidAmount    = payments.reduce((s, p) => s + paidAmountOf(p as any), 0);
  const remaining     = Math.max(totalAmount - paidAmount, 0);
  const progressPct   = totalAmount > 0 ? Math.round((paidAmount / totalAmount) * 100) : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-serif font-bold tracking-tight">To'lov</h1>
        <p className="text-muted-foreground mt-1">Kurs to'lovi va to'lovlar tarixi.</p>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: "Kurs narxi",    value: formatMoney(totalAmount), suffix: "so'm", className: "" },
          { label: "To'langan",     value: formatMoney(paidAmount),  suffix: "so'm", className: "text-green-600 dark:text-green-400" },
          { label: "Qoldiq",        value: formatMoney(remaining),   suffix: "so'm", className: remaining > 0 ? "text-destructive" : "text-green-600 dark:text-green-400" },
        ].map((s) => (
          <Card key={s.label}>
            <CardContent className="pt-5 pb-4 text-center">
              <div className={`text-2xl font-bold font-serif ${s.className}`}>{s.value}</div>
              <p className="text-xs text-muted-foreground">{s.suffix}</p>
              <p className="text-xs text-muted-foreground mt-1 uppercase tracking-wide">{s.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Progress */}
      <Card>
        <CardContent className="pt-5 pb-5 space-y-3">
          <div className="flex justify-between text-sm font-medium">
            <span>To'lov progressi</span>
            <span>{progressPct}%</span>
          </div>
          <Progress value={progressPct} className="h-3" />
          {progressPct === 100 && (
            <p className="text-sm text-green-600 dark:text-green-400 font-medium flex items-center gap-1">
              <CheckCircle2 className="h-4 w-4" /> To'liq to'langan
            </p>
          )}
        </CardContent>
      </Card>

      {/* History */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-primary" /> To'lovlar tarixi
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-center py-8 text-muted-foreground">Yuklanmoqda...</p>
          ) : payments.length === 0 ? (
            <p className="text-center py-8 text-muted-foreground">To'lovlar topilmadi.</p>
          ) : (
            <div className="space-y-3">
              {payments.map((p) => {
                const cfg = statusConfig[p.status] ?? statusConfig.unpaid;
                const Icon = cfg.icon;
                const paid = paidAmountOf(p as any);
                const rem = remainingOf(p as any);
                return (
                  <div key={p.id} className="flex items-center justify-between p-4 rounded-lg border bg-card">
                    <div className="flex items-center gap-3">
                      <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center">
                        <CreditCard className="h-4 w-4 text-primary" />
                      </div>
                      <div>
                        <p className="font-medium text-sm">{formatMonth(p.month)}</p>
                        {p.paidDate && (
                          <p className="text-xs text-muted-foreground">
                            {format(new Date(p.paidDate), "dd.MM.yyyy")}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <p className="font-semibold text-sm">{formatMoney(paid)} so'm</p>
                        {rem > 0 && ["unpaid", "partial"].includes(p.status) && (
                          <p className="text-xs text-destructive">qoldiq: {formatMoney(rem)} so'm</p>
                        )}
                        {p.amount > 0 && (
                          <p className="text-xs text-muted-foreground">/ {formatMoney(p.amount)} so'm</p>
                        )}
                      </div>
                      <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${cfg.className}`}>
                        <Icon className="h-3 w-3" />
                        {cfg.label}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
