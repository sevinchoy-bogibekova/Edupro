import { useState } from "react";
import { useListTeachers, useCreateTeacher, useUpdateTeacher, useDeleteTeacher, useListSubjects, getListTeachersQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Plus, Edit2, Trash2, UserSquare } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cleanPayload } from "@/lib/form-utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

const teacherSchema = z.object({
  firstName: z.string().min(1, "First name required"),
  lastName: z.string().min(1, "Last name required"),
  username: z.string().optional(),
  password: z.string().optional(),
  phone: z.string().optional(),
  subjectId: z.coerce.number().optional().transform(v => v === 0 ? undefined : v),
  experienceYears: z.coerce.number().optional().transform(v => v === 0 ? undefined : v),
});

export default function AdminTeachersPage() {
  const { data: teachers, isLoading } = useListTeachers();
  const { data: subjects } = useListSubjects();

  const createTeacher = useCreateTeacher();
  const updateTeacher = useUpdateTeacher();
  const deleteTeacher = useDeleteTeacher();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  const form = useForm<z.infer<typeof teacherSchema>>({
    resolver: zodResolver(teacherSchema),
    defaultValues: { firstName: "", lastName: "", username: "", password: "", phone: "" },
  });

  const onSubmit = (values: z.infer<typeof teacherSchema>) => {
    if (!editingId) {
      if (!values.username || values.username.trim().length < 1) {
        form.setError("username", { message: "Username majburiy" }); return;
      }
      if (!values.password || values.password.length < 4) {
        form.setError("password", { message: "Parol kamida 4 ta belgidan iborat bo'lishi kerak" }); return;
      }
    }

    if (editingId) {
      const { password, username, ...updateData } = values;
      updateTeacher.mutate({ id: editingId, data: cleanPayload(updateData) as any }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListTeachersQueryKey() });
          toast({ title: "O'qituvchi yangilandi" });
          setIsCreateOpen(false);
          setEditingId(null);
        },
        onError: (err: any) => {
          toast({ title: "Xatolik", description: err?.data?.error || err?.message || "Yangilab bo'lmadi", variant: "destructive" });
        }
      });
    } else {
      createTeacher.mutate({ data: cleanPayload(values as any) as any }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListTeachersQueryKey() });
          toast({ title: "O'qituvchi qo'shildi" });
          setIsCreateOpen(false);
          form.reset();
        },
        onError: (err: any) => {
          toast({ title: "Xatolik", description: err?.data?.error || err?.message || "Qo'shib bo'lmadi", variant: "destructive" });
        }
      });
    }
  };

  const handleEdit = (teacher: any) => {
    form.reset({
      firstName: teacher.firstName,
      lastName: teacher.lastName,
      username: teacher.username || "",
      password: "",
      phone: teacher.phone || "",
      subjectId: teacher.subjectId,
      experienceYears: teacher.experienceYears
    });
    setEditingId(teacher.id);
    setIsCreateOpen(true);
  };

  const doDeleteTeacher = async (id: number, force: boolean) => {
    const res = await fetch(`/api/teachers/${id}${force ? "?force=true" : ""}`, {
      method: "DELETE",
      credentials: "include",
    });
    if (res.ok) {
      queryClient.invalidateQueries({ queryKey: getListTeachersQueryKey() });
      toast({ title: "O'qituvchi o'chirildi" });
      return;
    }
    const body = await res.json().catch(() => ({} as any));
    if (res.status === 409 && !force) {
      const confirmForce = confirm(
        (body?.error || "Bu o'qituvchiga guruh(lar) biriktirilgan.") +
        "\n\nGuruh(lar)dan o'qituvchini olib tashlab, baribir o'chirilsinmi? " +
        "(Guruhlar o'zi o'chmaydi, faqat o'qituvchisiz qoladi.)"
      );
      if (confirmForce) {
        await doDeleteTeacher(id, true);
      }
      return;
    }
    toast({ title: "Xatolik", description: body?.error || "O'chirib bo'lmadi", variant: "destructive" });
  };

  const handleDelete = (id: number) => {
    if (!confirm("Bu o'qituvchini o'chirishni tasdiqlaysizmi?")) return;
    doDeleteTeacher(id, false);
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-serif font-bold tracking-tight">O'qituvchilar</h1>
          <p className="text-muted-foreground mt-1">O'qituvchilar tarkibi va fan taqsimotini boshqarish.</p>
        </div>
        <Dialog open={isCreateOpen} onOpenChange={(open) => {
          setIsCreateOpen(open);
          if (!open) { setEditingId(null); form.reset({ firstName: "", lastName: "", username: "", password: "", phone: "" }); }
        }}>
          <DialogTrigger asChild>
            <Button><Plus className="mr-2 h-4 w-4" /> O'qituvchi qo'shish</Button>
          </DialogTrigger>
          <DialogContent className="max-w-xl">
            <DialogHeader>
              <DialogTitle>{editingId ? "O'qituvchini tahrirlash" : "Yangi o'qituvchi"}</DialogTitle>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField control={form.control} name="firstName" render={({ field }) => (
                    <FormItem><FormLabel>Ismi</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="lastName" render={({ field }) => (
                    <FormItem><FormLabel>Familiyasi</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                </div>
                {!editingId && (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <FormField control={form.control} name="username" render={({ field }) => (
                      <FormItem><FormLabel>Login</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="password" render={({ field }) => (
                      <FormItem><FormLabel>Parol</FormLabel><FormControl><Input type="password" {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                  </div>
                )}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField control={form.control} name="subjectId" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Asosiy fan</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value?.toString() || ""}>
                        <FormControl><SelectTrigger><SelectValue placeholder="Tanlang" /></SelectTrigger></FormControl>
                        <SelectContent>
                          {subjects?.map(s => <SelectItem key={s.id} value={s.id.toString()}>{s.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="experienceYears" render={({ field }) => (
                    <FormItem><FormLabel>Tajriba (yil)</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                </div>
                <FormField control={form.control} name="phone" render={({ field }) => (
                  <FormItem><FormLabel>Telefon</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <DialogFooter>
                  <Button type="submit" disabled={createTeacher.isPending || updateTeacher.isPending}>Saqlash</Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><UserSquare className="h-5 w-5 text-secondary" /> O'qituvchilar ro'yxati</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>O'qituvchi</TableHead>
                  <TableHead>Fan</TableHead>
                  <TableHead>Tajriba</TableHead>
                  <TableHead>Guruhlar</TableHead>
                  <TableHead className="text-right">Amallar</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={5} className="text-center py-8">Yuklanmoqda...</TableCell></TableRow>
                ) : teachers?.length === 0 ? (
                  <TableRow><TableCell colSpan={5} className="text-center py-8">O'qituvchilar topilmadi.</TableCell></TableRow>
                ) : (
                  teachers?.map((teacher) => (
                    <TableRow key={teacher.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar className="h-8 w-8 border border-secondary/20">
                            <AvatarImage src={teacher.photoUrl || undefined} />
                            <AvatarFallback className="bg-secondary/10 text-secondary">{teacher.firstName[0]}{teacher.lastName[0]}</AvatarFallback>
                          </Avatar>
                          <div>
                            <div className="font-bold">{teacher.firstName} {teacher.lastName}</div>
                            <div className="text-xs text-muted-foreground">{teacher.phone || '-'}</div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        {teacher.subjectName ? (
                          <span className="bg-secondary/10 text-secondary-foreground px-2 py-1 rounded text-xs font-medium">{teacher.subjectName}</span>
                        ) : (
                          <span className="text-muted-foreground text-xs italic">Umumiy</span>
                        )}
                      </TableCell>
                      <TableCell className="text-sm">{teacher.experienceYears ? `${teacher.experienceYears} yil` : '-'}</TableCell>
                      <TableCell className="text-sm font-medium">{teacher.groupCount}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button variant="ghost" size="icon" onClick={() => handleEdit(teacher)}>
                            <Edit2 className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" className="text-destructive" onClick={() => handleDelete(teacher.id)}>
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
