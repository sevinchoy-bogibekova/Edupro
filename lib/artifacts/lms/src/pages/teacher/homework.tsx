import { useState } from "react";
import { useListHomework, useCreateHomework, useUpdateHomework, useDeleteHomework, useListGroups, useListSubjects, getListHomeworkQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Plus, Edit2, Trash2, BookMarked, Clock } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { useAuth } from "@/components/auth-provider";
import { Skeleton } from "@/components/ui/skeleton";

const hwSchema = z.object({
  title: z.string().min(1, "Sarlavha kiritilishi shart"),
  description: z.string().optional(),
  groupId: z.coerce.number().min(1, "Guruh tanlanishi shart"),
  subjectId: z.coerce.number().optional(),
  dueDate: z.string().min(1, "Topshirish muddati kiritilishi shart"),
});

export default function TeacherHomeworkPage() {
  const { user } = useAuth();
  const { data: homeworks, isLoading } = useListHomework(
    user?.profileId ? { teacherId: user.profileId } : undefined,
    { query: { queryKey: getListHomeworkQueryKey(user?.profileId ? { teacherId: user.profileId } : undefined), enabled: !!user?.profileId } }
  );
  const { data: groups } = useListGroups({ teacherId: user?.profileId ?? undefined });
  const { data: subjects } = useListSubjects();

  const createHw = useCreateHomework();
  const updateHw = useUpdateHomework();
  const deleteHw = useDeleteHomework();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  const form = useForm<z.infer<typeof hwSchema>>({
    resolver: zodResolver(hwSchema),
    defaultValues: { title: "", description: "", dueDate: "" },
  });

  const onSubmit = (values: z.infer<typeof hwSchema>) => {
    const data = { ...values, teacherId: user!.profileId! };
    if (editingId) {
      updateHw.mutate({ id: editingId, data }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListHomeworkQueryKey() });
          toast({ title: "Uyga vazifa yangilandi" });
          setIsCreateOpen(false);
          setEditingId(null);
        }
      });
    } else {
      createHw.mutate({ data }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListHomeworkQueryKey() });
          toast({ title: "Uyga vazifa berildi" });
          setIsCreateOpen(false);
          form.reset();
        }
      });
    }
  };

  const handleEdit = (hw: any) => {
    form.reset({
      title: hw.title,
      description: hw.description || "",
      groupId: hw.groupId,
      subjectId: hw.subjectId || undefined,
      dueDate: hw.dueDate.substring(0, 16)
    });
    setEditingId(hw.id);
    setIsCreateOpen(true);
  };

  const handleDelete = (id: number) => {
    if (confirm("Ushbu uyga vazifani o'chirishni xohlaysizmi?")) {
      deleteHw.mutate({ id }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListHomeworkQueryKey() });
          toast({ title: "Uyga vazifa o'chirildi" });
        }
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-serif font-bold tracking-tight">Uyga vazifalar</h1>
          <p className="text-muted-foreground mt-1">Guruhlaringiz uchun vazifalarni boshqaring.</p>
        </div>
        <Dialog open={isCreateOpen} onOpenChange={(open) => {
          setIsCreateOpen(open);
          if (!open) { setEditingId(null); form.reset({ title: "", description: "", dueDate: "" }); }
        }}>
          <DialogTrigger asChild>
            <Button><Plus className="mr-2 h-4 w-4" /> Vazifa berish</Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>{editingId ? "Vazifani tahrirlash" : "Yangi vazifa"}</DialogTitle>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField control={form.control} name="title" render={({ field }) => (
                  <FormItem><FormLabel>Sarlavha</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                )}/>
                <FormField control={form.control} name="description" render={({ field }) => (
                  <FormItem><FormLabel>Ko'rsatmalar</FormLabel><FormControl><Textarea {...field} rows={4} /></FormControl><FormMessage /></FormItem>
                )}/>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField control={form.control} name="groupId" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Guruh</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value?.toString() || ""}>
                        <FormControl><SelectTrigger><SelectValue placeholder="Tanlang" /></SelectTrigger></FormControl>
                        <SelectContent>
                          {groups?.map(g => <SelectItem key={g.id} value={g.id.toString()}>{g.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}/>
                  <FormField control={form.control} name="subjectId" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Fan</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value?.toString() || ""}>
                        <FormControl><SelectTrigger><SelectValue placeholder="Tanlang" /></SelectTrigger></FormControl>
                        <SelectContent>
                          {subjects?.map(s => <SelectItem key={s.id} value={s.id.toString()}>{s.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}/>
                </div>
                <FormField control={form.control} name="dueDate" render={({ field }) => (
                  <FormItem><FormLabel>Topshirish muddati</FormLabel><FormControl><Input type="datetime-local" {...field} /></FormControl><FormMessage /></FormItem>
                )}/>
                <DialogFooter>
                  <Button type="submit" disabled={createHw.isPending || updateHw.isPending}>Saqlash</Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {isLoading ? (
          [1, 2, 3].map(i => <Skeleton key={i} className="h-48" />)
        ) : homeworks?.length === 0 ? (
          <div className="col-span-full p-12 text-center border rounded-xl border-dashed">
            <BookMarked className="h-12 w-12 text-muted-foreground mx-auto mb-4 opacity-50" />
            <h3 className="text-lg font-medium text-foreground mb-1">Hali vazifa berilmagan</h3>
            <p className="text-muted-foreground">Yuqoridagi tugma yordamida birinchi vazifangizni yarating.</p>
          </div>
        ) : (
          homeworks?.map((hw) => (
            <Card key={hw.id} className="flex flex-col group">
              <CardHeader className="pb-4">
                <div className="flex justify-between items-start mb-2">
                  <span className="text-xs font-semibold bg-primary/10 text-primary px-2 py-1 rounded">
                    {hw.groupName}
                  </span>
                  <div className="opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleEdit(hw)}>
                      <Edit2 className="h-3 w-3" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => handleDelete(hw.id)}>
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
                <CardTitle className="text-lg line-clamp-1">{hw.title}</CardTitle>
                <CardDescription className="line-clamp-2 mt-2">{hw.description}</CardDescription>
              </CardHeader>
              <CardContent className="mt-auto pt-0 text-sm text-muted-foreground flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <BookMarked className="h-4 w-4" /> {hw.subjectName || 'Umumiy'}
                </div>
                <div className="flex items-center gap-2 text-destructive font-medium">
                  <Clock className="h-4 w-4" /> Muddat: {format(new Date(hw.dueDate), 'dd.MM.yyyy HH:mm')}
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
