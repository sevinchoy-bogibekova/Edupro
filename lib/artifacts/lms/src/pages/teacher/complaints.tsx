import { useState } from "react";
import { useListComplaints, useCreateComplaint, useDeleteComplaint, useListStudents, getListComplaintsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth-provider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import * as z from "zod";
import { Plus, Trash2, MessageSquareWarning, AlertTriangle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";

const complaintSchema = z.object({
  studentId: z.coerce.number().min(1, "O'quvchi tanlanishi shart"),
  text: z.string().min(5, "Shikoyat matni kamida 5 ta belgi bo'lishi kerak"),
});

export default function TeacherComplaintsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);

  const { data: complaints, isLoading } = useListComplaints({ teacherId: user?.profileId ?? undefined });
  const { data: students } = useListStudents({});
  const createComplaint = useCreateComplaint();
  const deleteComplaint = useDeleteComplaint();

  const form = useForm<z.infer<typeof complaintSchema>>({
    resolver: zodResolver(complaintSchema),
    defaultValues: { studentId: 0, text: "" },
  });

  const onSubmit = (values: z.infer<typeof complaintSchema>) => {
    createComplaint.mutate(
      { data: { studentId: values.studentId, text: values.text } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListComplaintsQueryKey() });
          toast({ title: "Shikoyat yuborildi", description: "Ota-onaga avtomatik bildirishnoma yuborildi." });
          setIsOpen(false);
          form.reset();
        },
        onError: () => toast({ title: "Xatolik yuz berdi", variant: "destructive" }),
      },
    );
  };

  const handleDelete = (id: number) => {
    if (!confirm("Shikoyatni o'chirishni tasdiqlaysizmi?")) return;
    deleteComplaint.mutate({ id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListComplaintsQueryKey() });
        toast({ title: "Shikoyat o'chirildi" });
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-serif font-bold tracking-tight">Shikoyatlar</h1>
          <p className="text-muted-foreground mt-1">O'quvchilar to'g'risidagi shikoyatlarni yozing. Ota-onaga avtomatik xabar boradi.</p>
        </div>
        <Dialog open={isOpen} onOpenChange={(o) => { setIsOpen(o); if (!o) form.reset(); }}>
          <DialogTrigger asChild>
            <Button variant="destructive"><Plus className="mr-2 h-4 w-4" /> Shikoyat yozish</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <MessageSquareWarning className="h-5 w-5 text-destructive" />
                Yangi shikoyat
              </DialogTitle>
            </DialogHeader>
            <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-md p-3 flex gap-2 text-sm">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <p className="text-amber-700 dark:text-amber-400">Shikoyat yuborilganda ota-onaga avtomatik bildirishnoma yuboriladi.</p>
            </div>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField control={form.control} name="studentId" render={({ field }) => (
                  <FormItem>
                    <FormLabel>O'quvchi</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value?.toString() || ""}>
                      <FormControl><SelectTrigger><SelectValue placeholder="O'quvchini tanlang" /></SelectTrigger></FormControl>
                      <SelectContent>
                        {students?.map((s) => (
                          <SelectItem key={s.id} value={s.id.toString()}>{s.firstName} {s.lastName}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="text" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Shikoyat matni</FormLabel>
                    <FormControl>
                      <Textarea rows={4} placeholder="Shikoyat sababini batafsil yozing..." {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <DialogFooter>
                  <Button type="submit" variant="destructive" disabled={createComplaint.isPending}>
                    {createComplaint.isPending ? "Yuborilmoqda..." : "Shikoyatni yuborish"}
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>

      {isLoading ? (
        <div className="py-8 text-center text-muted-foreground">Yuklanmoqda...</div>
      ) : !complaints?.length ? (
        <div className="py-12 text-center border border-dashed rounded-lg text-muted-foreground">
          Hozircha shikoyatlar yo'q.
        </div>
      ) : (
        <div className="space-y-3">
          {complaints.map((c) => (
            <Card key={c.id} className="border-destructive/20">
              <CardContent className="pt-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-sm font-semibold">O'quvchi: {c.studentName}</span>
                      <span className="text-xs text-muted-foreground">
                        {format(new Date(c.createdAt), "dd.MM.yyyy HH:mm")}
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground bg-destructive/5 border border-destructive/10 rounded p-3">{c.text}</p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive hover:bg-destructive/10 shrink-0"
                    onClick={() => handleDelete(c.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
