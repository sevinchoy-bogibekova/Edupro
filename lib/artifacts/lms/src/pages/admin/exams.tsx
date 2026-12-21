import { useState } from "react";
import {
  useListExams,
  useCreateExam,
  useUpdateExam,
  useDeleteExam,
  useListGroups,
  useListSubjects,
  getListExamsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import * as z from "zod";
import { Plus, Edit2, Trash2, ClipboardList, Clock, Users } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { ExamGradingDialog } from "@/components/exam-grading-dialog";

const examSchema = z.object({
  title: z.string().min(1, "Imtihon nomi kiritilishi shart"),
  groupId: z.coerce.number().min(1, "Guruh tanlanishi shart"),
  subjectId: z.coerce.number().min(1, "Fan tanlanishi shart"),
  examDate: z.string().min(1, "Sana kiritilishi shart"),
  examTime: z.string().min(1, "Soat kiritilishi shart"),
  maxScore: z.coerce.number().min(1).max(100),
});

function isExamPast(exam: { examDate: string; examTime?: string | null }): boolean {
  const now = new Date();
  const todayStr = now.toISOString().substring(0, 10);
  const examDateStr = exam.examDate.substring(0, 10);
  if (examDateStr < todayStr) return true;
  if (examDateStr > todayStr) return false;
  if (!exam.examTime) return true;
  const [hours, minutes] = exam.examTime.split(":").map(Number);
  const examDateTime = new Date(now);
  examDateTime.setHours(hours, minutes, 0, 0);
  return now >= examDateTime;
}

export default function AdminExamsPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [gradingExam, setGradingExam] = useState<{
    id: number;
    groupId: number;
    maxScore: number;
    title: string;
  } | null>(null);

  const { data: exams, isLoading } = useListExams({});
  const { data: groups } = useListGroups({});
  const { data: subjects } = useListSubjects();
  const createExam = useCreateExam();
  const updateExam = useUpdateExam();
  const deleteExam = useDeleteExam();

  const defaultValues = {
    title: "",
    groupId: 0,
    subjectId: 0,
    examDate: "",
    examTime: "",
    maxScore: 100,
  };

  const form = useForm<z.infer<typeof examSchema>>({
    resolver: zodResolver(examSchema),
    defaultValues,
  });

  const onSubmit = (values: z.infer<typeof examSchema>) => {
    const payload = {
      title: values.title,
      groupId: Number(values.groupId),
      subjectId: Number(values.subjectId),
      examDate: values.examDate,
      examTime: values.examTime,
      maxScore: Number(values.maxScore),
    };
    if (editingId) {
      updateExam.mutate(
        { id: editingId, data: payload },
        {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: getListExamsQueryKey() });
            toast({ title: "Imtihon yangilandi" });
            setIsOpen(false);
            setEditingId(null);
            form.reset(defaultValues);
          },
          onError: (err: any) => {
            toast({ title: "Xatolik", description: err?.data?.error || err?.message || "Yangilab bo'lmadi", variant: "destructive" });
          },
        },
      );
    } else {
      createExam.mutate(
        { data: payload },
        {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: getListExamsQueryKey() });
            toast({ title: "Imtihon muvaffaqiyatli yaratildi" });
            setIsOpen(false);
            form.reset(defaultValues);
          },
          onError: (err: any) => {
            toast({ title: "Xatolik", description: err?.data?.error || err?.message || "Qo'shib bo'lmadi", variant: "destructive" });
          },
        },
      );
    }
  };

  const handleEdit = (exam: any) => {
    form.reset({
      title: exam.title ?? "",
      groupId: exam.groupId ?? 0,
      subjectId: exam.subjectId ?? 0,
      examDate: (exam.examDate ?? "").substring(0, 10),
      examTime: exam.examTime ?? "",
      maxScore: exam.maxScore ?? 100,
    });
    setEditingId(exam.id);
    setIsOpen(true);
  };

  const handleDelete = (id: number) => {
    if (!confirm("Imtihonni o'chirishni tasdiqlaysizmi?")) return;
    deleteExam.mutate(
      { id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListExamsQueryKey() });
          toast({ title: "Imtihon o'chirildi" });
        },
        onError: (err: any) => {
          toast({ title: "Xatolik", description: err?.data?.error || err?.message || "O'chirib bo'lmadi", variant: "destructive" });
        },
      },
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-serif font-bold tracking-tight">
            Imtihonlar
          </h1>
          <p className="text-muted-foreground mt-1">
            Barcha guruhlar uchun imtihon sanasi va vaqtini belgilang.
          </p>
        </div>
        <Dialog
          open={isOpen}
          onOpenChange={(o) => {
            setIsOpen(o);
            if (!o) {
              setEditingId(null);
              form.reset(defaultValues);
            }
          }}
        >
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" /> Imtihon qo'shish
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editingId ? "Imtihonni tahrirlash" : "Yangi imtihon"}
              </DialogTitle>
            </DialogHeader>
            <Form {...form}>
              <form
                onSubmit={form.handleSubmit(onSubmit)}
                className="space-y-4"
              >
                <FormField
                  control={form.control}
                  name="title"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Imtihon nomi</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="Masalan: Yakuniy imtihon"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="groupId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Guruh</FormLabel>
                        <Select
                          onValueChange={field.onChange}
                          value={field.value?.toString() || ""}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Guruh tanlang" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {groups?.map((g) => (
                              <SelectItem key={g.id} value={g.id.toString()}>
                                {g.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="subjectId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Fan</FormLabel>
                        <Select
                          onValueChange={field.onChange}
                          value={field.value?.toString() || ""}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Fan tanlang" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {subjects?.map((s) => (
                              <SelectItem key={s.id} value={s.id.toString()}>
                                {s.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <FormField
                    control={form.control}
                    name="examDate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Sana</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="examTime"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Soat</FormLabel>
                        <FormControl>
                          <div className="relative">
                            <Clock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                              type="time"
                              className="pl-9"
                              {...field}
                            />
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="maxScore"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Maks. ball</FormLabel>
                        <FormControl>
                          <Input type="number" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <DialogFooter>
                  <Button
                    type="submit"
                    disabled={createExam.isPending || updateExam.isPending}
                  >
                    Saqlash
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-primary" /> Imtihonlar
            jadvali
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Imtihon nomi</TableHead>
                  <TableHead>Guruh</TableHead>
                  <TableHead>Fan</TableHead>
                  <TableHead>Sana</TableHead>
                  <TableHead>Soat</TableHead>
                  <TableHead>Maks. ball</TableHead>
                  <TableHead>Holat</TableHead>
                  <TableHead className="text-right">Amallar</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-8">
                      Yuklanmoqda...
                    </TableCell>
                  </TableRow>
                ) : !exams?.length ? (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className="text-center py-8 text-muted-foreground"
                    >
                      Imtihonlar yo'q.
                    </TableCell>
                  </TableRow>
                ) : (
                  exams.map((exam: any) => {
                    const past = isExamPast(exam);
                    return (
                      <TableRow key={exam.id}>
                        <TableCell className="font-medium">
                          {exam.title}
                        </TableCell>
                        <TableCell>{exam.groupName}</TableCell>
                        <TableCell>{exam.subjectName}</TableCell>
                        <TableCell>
                          <span
                            className={`font-medium ${past ? "text-muted-foreground" : "text-primary"}`}
                          >
                            {format(new Date(exam.examDate), "dd.MM.yyyy")}
                          </span>
                        </TableCell>
                        <TableCell className="text-muted-foreground text-sm">
                          {exam.examTime || "—"}
                        </TableCell>
                        <TableCell>{exam.maxScore}</TableCell>
                        <TableCell>
                          {past ? (
                            <Badge variant="secondary">O'tib ketgan</Badge>
                          ) : (
                            <Badge className="bg-primary/10 text-primary border-primary/20">
                              Rejalangan
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            {past && (
                              <Button
                                variant="ghost"
                                size="icon"
                                title="O'quvchilarni baholash"
                                onClick={() =>
                                  setGradingExam({
                                    id: exam.id,
                                    groupId: exam.groupId,
                                    maxScore: exam.maxScore,
                                    title: exam.title,
                                  })
                                }
                              >
                                <Users className="h-4 w-4 text-primary" />
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleEdit(exam)}
                            >
                              <Edit2 className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="text-destructive"
                              onClick={() => handleDelete(exam.id)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <ExamGradingDialog
        examId={gradingExam?.id ?? null}
        groupId={gradingExam?.groupId ?? 0}
        maxScore={gradingExam?.maxScore ?? 100}
        examTitle={gradingExam?.title ?? ""}
        isOpen={!!gradingExam}
        onClose={() => setGradingExam(null)}
      />
    </div>
  );
}
