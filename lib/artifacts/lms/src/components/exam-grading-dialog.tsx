import { useEffect, useState } from "react";
import {
  useListStudents,
  getListStudentsQueryKey,
  useListExamResults,
  useSubmitExamResults,
  getListExamResultsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { Users, CheckCircle2 } from "lucide-react";

interface ExamGradingDialogProps {
  examId: number | null;
  groupId: number;
  maxScore: number;
  examTitle: string;
  isOpen: boolean;
  onClose: () => void;
}

export function ExamGradingDialog({
  examId,
  groupId,
  maxScore,
  examTitle,
  isOpen,
  onClose,
}: ExamGradingDialogProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [scores, setScores] = useState<Record<number, string>>({});

  const { data: students, isLoading: studentsLoading } = useListStudents(
    { groupId },
    { query: { queryKey: getListStudentsQueryKey({ groupId }), enabled: isOpen && !!groupId } },
  );
  const { data: existingResults, isLoading: resultsLoading } = useListExamResults(
    examId ?? 0,
    { query: { queryKey: getListExamResultsQueryKey(examId ?? 0), enabled: isOpen && !!examId } },
  );
  const submitResults = useSubmitExamResults();

  // Pre-fill existing scores when data loads
  useEffect(() => {
    if (!existingResults) return;
    const prefilled: Record<number, string> = {};
    existingResults.forEach((r: any) => {
      prefilled[r.studentId] = String(r.score);
    });
    setScores(prefilled);
  }, [existingResults]);

  // Reset when dialog closes
  useEffect(() => {
    if (!isOpen) {
      setScores({});
    }
  }, [isOpen]);

  const handleSave = () => {
    if (!examId || !students) return;
    const results = students.map((s) => ({
      studentId: s.id,
      score: Math.min(
        maxScore,
        Math.max(0, parseInt(scores[s.id] ?? "0", 10) || 0),
      ),
    }));
    submitResults.mutate(
      { id: examId, data: { results } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({
            queryKey: getListExamResultsQueryKey(examId),
          });
          toast({ title: "Natijalar muvaffaqiyatli saqlandi" });
          onClose();
        },
        onError: () =>
          toast({ title: "Xatolik yuz berdi", variant: "destructive" }),
      },
    );
  };

  const isLoading = studentsLoading || resultsLoading;
  const alreadyGraded = (existingResults?.length ?? 0) > 0;

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" />
            {examTitle} — Baholash
          </DialogTitle>
        </DialogHeader>

        {isLoading ? (
          <div className="py-8 text-center text-muted-foreground">
            Yuklanmoqda...
          </div>
        ) : !students?.length ? (
          <div className="py-8 text-center text-muted-foreground">
            Bu guruhda o'quvchilar yo'q.
          </div>
        ) : (
          <>
            {alreadyGraded && (
              <div className="flex items-center gap-2 text-xs text-green-700 bg-green-50 border border-green-200 rounded-md px-3 py-2">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                Bu imtihon baholari avval kiritilgan. Tahrirlash uchun balllarni
                o'zgartiring va saqlang.
              </div>
            )}
            <div className="rounded-md border max-h-[50vh] overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>O'quvchi</TableHead>
                    <TableHead className="w-36 text-right">
                      Ball (maks: {maxScore})
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {students.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="font-medium">
                        {s.firstName} {s.lastName}
                      </TableCell>
                      <TableCell className="text-right">
                        <Input
                          type="number"
                          min={0}
                          max={maxScore}
                          value={scores[s.id] ?? ""}
                          onChange={(e) =>
                            setScores((prev) => ({
                              ...prev,
                              [s.id]: e.target.value,
                            }))
                          }
                          className="h-8 w-24 text-sm ml-auto"
                          placeholder="0"
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={onClose}>
                Bekor qilish
              </Button>
              <Button onClick={handleSave} disabled={submitResults.isPending}>
                {submitResults.isPending ? "Saqlanmoqda..." : "Saqlash"}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
