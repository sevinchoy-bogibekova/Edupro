import { useState } from "react";
import { useListSubjects, useCreateSubject, useUpdateSubject, useDeleteSubject, getListSubjectsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Plus, Edit2, Trash2, BookOpen } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const subjectSchema = z.object({
  name: z.string().min(1, "Subject name is required"),
});

export default function AdminSubjectsPage() {
  const { data: subjects, isLoading } = useListSubjects();
  const createSubject = useCreateSubject();
  const updateSubject = useUpdateSubject();
  const deleteSubject = useDeleteSubject();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  
  const form = useForm<z.infer<typeof subjectSchema>>({
    resolver: zodResolver(subjectSchema),
    defaultValues: { name: "" },
  });

  const onSubmit = (values: z.infer<typeof subjectSchema>) => {
    if (editingId) {
      updateSubject.mutate({ id: editingId, data: values }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListSubjectsQueryKey() });
          toast({ title: "Fan yangilandi" });
          setIsCreateOpen(false);
          setEditingId(null);
        },
        onError: (err: any) => {
          toast({ title: "Xatolik", description: err?.data?.error || err?.message || "Yangilab bo'lmadi", variant: "destructive" });
        }
      });
    } else {
      createSubject.mutate({ data: values }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListSubjectsQueryKey() });
          toast({ title: "Fan qo'shildi" });
          setIsCreateOpen(false);
          form.reset();
        },
        onError: (err: any) => {
          toast({ title: "Xatolik", description: err?.data?.error || err?.message || "Qo'shib bo'lmadi", variant: "destructive" });
        }
      });
    }
  };

  const handleEdit = (subject: any) => {
    form.reset({ name: subject.name });
    setEditingId(subject.id);
    setIsCreateOpen(true);
  };

  const doDeleteSubject = async (id: number, force: boolean) => {
    const res = await fetch(`/api/subjects/${id}${force ? "?force=true" : ""}`, {
      method: "DELETE",
      credentials: "include",
    });
    if (res.ok) {
      queryClient.invalidateQueries({ queryKey: getListSubjectsQueryKey() });
      toast({ title: "Fan o'chirildi" });
      return;
    }
    const body = await res.json().catch(() => ({} as any));
    if (res.status === 409 && !force) {
      const confirmForce = confirm(
        (body?.error || "Bu fan ishlatilmoqda.") +
        "\n\nBog'liq o'qituvchi/guruh/test/vazifalardan fanni olib tashlab, baribir " +
        "o'chirilsinmi? (Ular o'zi o'chmaydi, faqat fansiz qoladi.)"
      );
      if (confirmForce) {
        await doDeleteSubject(id, true);
      }
      return;
    }
    toast({ title: "Xatolik", description: body?.error || "O'chirib bo'lmadi", variant: "destructive" });
  };

  const handleDelete = (id: number) => {
    if (!confirm("Bu fanni o'chirishni tasdiqlaysizmi?")) return;
    doDeleteSubject(id, false);
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-serif font-bold tracking-tight">Subjects</h1>
          <p className="text-muted-foreground mt-1">Manage educational subjects taught at the center.</p>
        </div>
        <Dialog open={isCreateOpen} onOpenChange={(open) => {
          setIsCreateOpen(open);
          if (!open) { setEditingId(null); form.reset({ name: "" }); }
        }}>
          <DialogTrigger asChild>
            <Button><Plus className="mr-2 h-4 w-4" /> Add Subject</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editingId ? "Edit Subject" : "Create Subject"}</DialogTitle>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Subject Name</FormLabel>
                      <FormControl><Input {...field} placeholder="e.g. Mathematics" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <DialogFooter>
                  <Button type="submit" disabled={createSubject.isPending || updateSubject.isPending}>
                    Save Subject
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
            <BookOpen className="h-5 w-5 text-primary" /> All Subjects
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[100px]">ID</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={3} className="text-center py-8">Loading...</TableCell></TableRow>
                ) : subjects?.length === 0 ? (
                  <TableRow><TableCell colSpan={3} className="text-center py-8">No subjects found.</TableCell></TableRow>
                ) : (
                  subjects?.map((subject) => (
                    <TableRow key={subject.id}>
                      <TableCell className="font-medium text-muted-foreground">#{subject.id}</TableCell>
                      <TableCell className="font-bold">{subject.name}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button variant="ghost" size="icon" onClick={() => handleEdit(subject)}>
                            <Edit2 className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" className="text-destructive" onClick={() => handleDelete(subject.id)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
