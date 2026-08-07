import { useListHomework, useSubmitHomework, getListHomeworkQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { CheckCircle2, Clock, Upload } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { useAuth } from "@/components/auth-provider";
import { useState } from "react";

export default function StudentHomeworkPage() {
  const { user } = useAuth();
  const { data: homeworks, isLoading } = useListHomework(
    user?.profileId ? { studentId: user.profileId } : undefined,
    { query: { queryKey: getListHomeworkQueryKey(user?.profileId ? { studentId: user.profileId } : undefined), enabled: !!user?.profileId } }
  );
  const submitHomework = useSubmitHomework();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [selectedHw, setSelectedHw] = useState<any>(null);
  const [content, setContent] = useState("");
  const [fileUrl, setFileUrl] = useState("");

  const handleSubmit = () => {
    if (!selectedHw) return;

    submitHomework.mutate({
      id: selectedHw.id,
      data: { studentId: user!.profileId!, content, fileUrl }
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListHomeworkQueryKey() });
        toast({ title: "Uyga vazifa muvaffaqiyatli topshirildi" });
        setSelectedHw(null);
        setContent("");
        setFileUrl("");
      }
    });
  };

  const pendingHomeworks = homeworks?.filter(hw => !hw.mySubmission || hw.mySubmission.status === 'pending') || [];
  const completedHomeworks = homeworks?.filter(hw => hw.mySubmission && hw.mySubmission.status !== 'pending') || [];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-serif font-bold tracking-tight">Mening uyga vazifalarim</h1>
        <p className="text-muted-foreground mt-1">Topshiriqlar va ishlaringizni kuzating.</p>
      </div>

      <div className="space-y-4">
        <h2 className="text-xl font-serif font-bold flex items-center gap-2">
          <Clock className="h-5 w-5 text-destructive" /> Bajarilishi kerak ({pendingHomeworks.length})
        </h2>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {isLoading ? (
            [1, 2].map(i => <Skeleton key={i} className="h-48" />)
          ) : pendingHomeworks.length === 0 ? (
            <div className="col-span-full p-8 text-center border rounded-xl border-dashed">
              <p className="text-muted-foreground">Barcha vazifalar bajarilgan! 🎉</p>
            </div>
          ) : (
            pendingHomeworks.map((hw) => {
              const isLate = new Date() > new Date(hw.dueDate);
              return (
                <Card key={hw.id} className={`flex flex-col ${isLate ? 'border-destructive/50 shadow-sm shadow-destructive/10' : ''}`}>
                  <CardHeader className="pb-4">
                    <div className="flex justify-between items-start mb-2">
                      <span className="text-xs font-semibold bg-primary/10 text-primary px-2 py-1 rounded">
                        {hw.subjectName}
                      </span>
                      {isLate ? (
                        <span className="text-xs font-bold text-destructive bg-destructive/10 px-2 py-1 rounded">KECHIKDI</span>
                      ) : (
                        <span className="text-xs font-medium text-muted-foreground">
                          {format(new Date(hw.dueDate), 'dd.MM')}
                        </span>
                      )}
                    </div>
                    <CardTitle className="text-lg line-clamp-1">{hw.title}</CardTitle>
                    <CardDescription className="line-clamp-2 mt-2">{hw.description}</CardDescription>
                  </CardHeader>
                  <CardFooter className="mt-auto pt-4 border-t bg-muted/20">
                    <Dialog open={selectedHw?.id === hw.id} onOpenChange={(o) => {
                      if (!o) { setSelectedHw(null); setContent(""); setFileUrl(""); }
                      else setSelectedHw(hw);
                    }}>
                      <DialogTrigger asChild>
                        <Button className="w-full">Ishni topshirish</Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Vazifani topshirish</DialogTitle>
                          <p className="text-sm text-muted-foreground">{hw.title}</p>
                        </DialogHeader>
                        <div className="space-y-4 py-4">
                          <div className="space-y-2">
                            <label className="text-sm font-medium">Javobingiz</label>
                            <Textarea
                              value={content}
                              onChange={(e) => setContent(e.target.value)}
                              placeholder="Javobingizni yoki izohingizni yozing..."
                              rows={5}
                            />
                          </div>
                          <div className="space-y-2">
                            <label className="text-sm font-medium">Havola</label>
                            <div className="flex gap-2">
                              <Input
                                value={fileUrl}
                                onChange={(e) => setFileUrl(e.target.value)}
                                placeholder="https://docs.google.com/..."
                              />
                            </div>
                            <p className="text-xs text-muted-foreground">Google Doc, Drive va h.k. havolasini joylashtiring.</p>
                          </div>
                        </div>
                        <DialogFooter>
                          <Button onClick={handleSubmit} disabled={submitHomework.isPending || (!content && !fileUrl)}>
                            <Upload className="mr-2 h-4 w-4" /> Topshirish
                          </Button>
                        </DialogFooter>
                      </DialogContent>
                    </Dialog>
                  </CardFooter>
                </Card>
              );
            })
          )}
        </div>
      </div>

      <div className="space-y-4">
        <h2 className="text-xl font-serif font-bold flex items-center gap-2">
          <CheckCircle2 className="h-5 w-5 text-green-600" /> Bajarilgan
        </h2>

        <div className="space-y-3">
          {isLoading ? (
            <Skeleton className="h-20" />
          ) : completedHomeworks.length === 0 ? (
            <p className="text-sm text-muted-foreground pl-7">Hali bajarilgan vazifa yo'q.</p>
          ) : (
            completedHomeworks.map((hw) => (
              <Card key={hw.id} className="opacity-75 hover:opacity-100 transition-opacity">
                <div className="flex items-center justify-between p-4">
                  <div className="flex items-center gap-4">
                    <div className="h-10 w-10 rounded-full bg-green-100 text-green-700 flex items-center justify-center">
                      <CheckCircle2 className="h-5 w-5" />
                    </div>
                    <div>
                      <h4 className="font-bold">{hw.title}</h4>
                      <p className="text-sm text-muted-foreground flex items-center gap-2">
                        {hw.subjectName} • Topshirildi: {hw.mySubmission?.submittedAt ? format(new Date(hw.mySubmission.submittedAt), 'dd.MM.yyyy HH:mm') : 'Noma\'lum'}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    {hw.mySubmission?.grade !== undefined && hw.mySubmission?.grade !== null ? (
                      <div>
                        <div className="text-xl font-bold font-serif text-primary">{hw.mySubmission.grade}/100</div>
                        <div className="text-xs text-muted-foreground">Baho</div>
                      </div>
                    ) : (
                      <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Ko'rib chiqilmoqda</span>
                    )}
                  </div>
                </div>
                {hw.mySubmission?.teacherComment && (
                  <div className="px-4 pb-4">
                    <div className="bg-primary/5 p-3 rounded-md text-sm border-l-2 border-primary">
                      <span className="font-semibold mr-2">O'qituvchi izohi:</span>
                      {hw.mySubmission.teacherComment}
                    </div>
                  </div>
                )}
              </Card>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
