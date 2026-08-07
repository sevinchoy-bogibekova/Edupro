import { useListContracts } from "@workspace/api-client-react";
import { useAuth } from "@/components/auth-provider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FileText, CheckCircle2, Clock, XCircle } from "lucide-react";
import { format } from "date-fns";

const statusConfig: Record<string, { label: string; className: string; icon: React.ElementType }> = {
  active:    { label: "Faol",         className: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400", icon: CheckCircle2 },
  expired:   { label: "Muddati o'tgan", className: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-500", icon: Clock },
  cancelled: { label: "Bekor qilingan", className: "bg-destructive/10 text-destructive", icon: XCircle },
};

function formatMoney(amount: number) {
  return amount.toLocaleString("uz-UZ");
}

export default function StudentContractPage() {
  const { user } = useAuth();
  const { data: contracts = [], isLoading } = useListContracts(
    user?.profileId ? { studentId: user.profileId } : undefined,
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-serif font-bold tracking-tight">Shartnoma</h1>
        <p className="text-muted-foreground mt-1">O'quv markazi bilan tuzilgan shartnomangiz.</p>
      </div>

      {isLoading ? (
        <p className="text-center py-12 text-muted-foreground">Yuklanmoqda...</p>
      ) : contracts.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-16">
            <FileText className="h-12 w-12 text-muted-foreground/40" />
            <p className="text-muted-foreground text-sm">Shartnoma topilmadi.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {contracts.map((c) => {
            const cfg = statusConfig[c.status] ?? statusConfig.active;
            const Icon = cfg.icon;
            return (
              <Card key={c.id} className="overflow-hidden">
                <CardHeader className="bg-muted/30 border-b pb-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                        <FileText className="h-5 w-5 text-primary" />
                      </div>
                      <div>
                        <CardTitle className="text-base">Shartnoma №{c.contractNumber}</CardTitle>
                        <p className="text-xs text-muted-foreground mt-0.5">{c.studentName}</p>
                      </div>
                    </div>
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${cfg.className}`}>
                      <Icon className="h-3.5 w-3.5" />
                      {cfg.label}
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="pt-5 space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wide">Summa</p>
                      <p className="text-lg font-bold font-serif mt-1">{formatMoney(c.amount)} so'm</p>
                    </div>
                    {c.signedAt && (
                      <div>
                        <p className="text-xs text-muted-foreground uppercase tracking-wide">Imzolangan sana</p>
                        <p className="text-sm font-medium mt-1">
                          {format(new Date(c.signedAt), "dd.MM.yyyy, HH:mm")}
                        </p>
                      </div>
                    )}
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wide">Yaratilgan</p>
                      <p className="text-sm font-medium mt-1">
                        {format(new Date(c.createdAt), "dd.MM.yyyy")}
                      </p>
                    </div>
                  </div>

                  {c.signedAt && (
                    <div className="flex items-center gap-2 text-sm text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/20 rounded-lg px-4 py-2.5">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>
                        Elektron imzo bilan imzolangan · {format(new Date(c.signedAt), "dd.MM.yyyy, HH:mm")}
                      </span>
                    </div>
                  )}

                  {c.notes && (
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Izoh</p>
                      <p className="text-sm">{c.notes}</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
