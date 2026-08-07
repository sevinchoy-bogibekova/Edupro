import { useState } from "react";
import { useListStudents, useCreateStudent, useUpdateStudent, useDeleteStudent, useListGroups, useListParents, getListStudentsQueryKey, getListGroupsQueryKey } from "@workspace/api-client-react";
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
import { Plus, Edit2, Trash2, GraduationCap } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cleanPayload } from "@/lib/form-utils";
import { useAuth } from "@/components/auth-provider";

const studentSchema = z.object({
  firstName: z.string().min(1, "First name required"),
  lastName: z.string().min(1, "Last name required"),
  username: z.string().optional(),
  password: z.string().optional(),
  phone: z.string().optional(),
  address: z.string().optional(),
  birthDate: z.string().optional(),
  groupName: z.string().optional(),
  groupId: z.coerce.number().optional().transform(val => val === 0 ? undefined : val),
  parentId: z.coerce.number().optional().transform(val => val === 0 ? undefined : val),
});

export default function AdminStudentsPage() {
  const { user } = useAuth();
  const isReceptionist = user?.role === "receptionist";
  const { data: students, isLoading } = useListStudents({});
  const { data: groups } = useListGroups({});
  const { data: parents } = useListParents();

  const createStudent = useCreateStudent();
  const updateStudent = useUpdateStudent();
  const deleteStudent = useDeleteStudent();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  const form = useForm<z.infer<typeof studentSchema>>({
    resolver: zodResolver(studentSchema),
    defaultValues: { firstName: "", lastName: "", username: "", password: "", phone: "", address: "", birthDate: "", groupName: "" },
  });

  const onSubmit = (values: z.infer<typeof studentSchema>) => {
    if (!editingId) {
      if (isReceptionist && (!values.groupName || !values.groupName.trim())) {
        form.setError("groupName", { message: "Fan / guruh nomi majburiy" });
        return;
      }
      if (!isReceptionist && (!values.username || values.username.trim().length < 1)) {
        form.setError("username", { message: "Username majburiy" }); return;
      }
      if (!isReceptionist && (!values.password || values.password.length < 4)) {
        form.setError("password", { message: "Parol kamida 4 ta belgidan iborat bo'lishi kerak" }); return;
      }
    }

    if (editingId) {
       const { password, username, groupName, ...updateData } = values;
      updateStudent.mutate({ id: editingId, data: cleanPayload(updateData) as any }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListStudentsQueryKey() });
          toast({ title: "O'quvchi yangilandi" });
          setIsCreateOpen(false);
          setEditingId(null);
        },
        onError: (err: any) => {
          toast({ title: "Xatolik", description: err?.data?.error || err?.message || "Yangilab bo'lmadi", variant: "destructive" });
        }
      });
    } else {
       const createData = isReceptionist
         ? { ...values, groupId: undefined, parentId: undefined, birthDate: undefined }
         : values;
       createStudent.mutate({ data: cleanPayload(createData as any) as any }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListStudentsQueryKey() });
           queryClient.invalidateQueries({ queryKey: getListGroupsQueryKey() });
           queryClient.invalidateQueries({ queryKey: ["receptionist-dashboard"] });
          toast({ title: "O'quvchi qo'shildi" });
          setIsCreateOpen(false);
           form.reset({ firstName: "", lastName: "", username: "", password: "", phone: "", address: "", birthDate: "", groupName: "" });
        },
        onError: (err: any) => {
          toast({ title: "Xatolik", description: err?.data?.error || err?.message || "Qo'shib bo'lmadi", variant: "destructive" });
        }
      });
    }
  };

  const handleEdit = (student: any) => {
    form.reset({
      firstName: student.firstName,
      lastName: student.lastName,
      username: student.username || "",
      password: "", // Don't prefill password
      phone: student.phone || "",
      address: student.address || "",
       birthDate: student.birthDate ? student.birthDate.substring(0, 10) : "",
       groupName: student.groupName || "",
      groupId: student.groupId,
      parentId: student.parentId
    });
    setEditingId(student.id);
    setIsCreateOpen(true);
  };

  const handleDelete = (id: number) => {
    if (confirm("Bu o'quvchini o'chirishni tasdiqlaysizmi?")) {
      deleteStudent.mutate({ id }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListStudentsQueryKey() });
          toast({ title: "O'quvchi o'chirildi" });
        },
        onError: (err: any) => {
          toast({ title: "Xatolik", description: err?.data?.error || err?.message || "O'chirib bo'lmadi", variant: "destructive" });
        }
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-serif font-bold tracking-tight">O'quvchilar</h1>
          <p className="text-muted-foreground mt-1">O'quvchilar ro'yxatini boshqaring.</p>
        </div>
        <Dialog open={isCreateOpen} onOpenChange={(open) => {
          setIsCreateOpen(open);
           if (!open) { setEditingId(null); form.reset({ firstName: "", lastName: "", username: "", password: "", phone: "", address: "", birthDate: "", groupName: "" }); }
        }}>
          <DialogTrigger asChild>
            <Button><Plus className="mr-2 h-4 w-4" /> O'quvchi qo'shish</Button>
          </DialogTrigger>
          <DialogContent className="max-w-xl">
            <DialogHeader>
              <DialogTitle>{editingId ? "O'quvchini tahrirlash" : "Yangi o'quvchi"}</DialogTitle>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <FormField control={form.control} name="firstName" render={({ field }) => (
                    <FormItem><FormLabel>Ismi</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="lastName" render={({ field }) => (
                    <FormItem><FormLabel>Familiyasi</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                </div>
                 {!editingId && (isReceptionist ? (
                   <FormField control={form.control} name="groupName" render={({ field }) => (
                     <FormItem>
                        <FormLabel>Fan / guruh nomi <span className="text-destructive">*</span></FormLabel>
                       <FormControl><Input {...field} placeholder="Masalan: Ingliz tili Beginner" /></FormControl>
                       <FormMessage />
                     </FormItem>
                   )} />
                 ) : (
                   <div className="grid grid-cols-2 gap-4">
                     <FormField control={form.control} name="username" render={({ field }) => (
                       <FormItem><FormLabel>Login</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                     )} />
                     <FormField control={form.control} name="password" render={({ field }) => (
                       <FormItem><FormLabel>Parol</FormLabel><FormControl><Input type="password" {...field} /></FormControl><FormMessage /></FormItem>
                     )} />
                   </div>
                 ))}
                 {!isReceptionist && <div className="grid grid-cols-2 gap-4">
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
                   )} />
                   <FormField control={form.control} name="parentId" render={({ field }) => (
                     <FormItem>
                       <FormLabel>Ota-ona</FormLabel>
                       <Select onValueChange={field.onChange} value={field.value?.toString() || ""}>
                         <FormControl><SelectTrigger><SelectValue placeholder="Tanlang" /></SelectTrigger></FormControl>
                         <SelectContent>
                           {parents?.map(p => <SelectItem key={p.id} value={p.id.toString()}>{p.firstName} {p.lastName}</SelectItem>)}
                         </SelectContent>
                       </Select>
                       <FormMessage />
                     </FormItem>
                   )} />
                 </div>}
                 {!isReceptionist && (
                   <div className="grid grid-cols-2 gap-4">
                     <FormField control={form.control} name="birthDate" render={({ field }) => (
                       <FormItem><FormLabel>Tug'ilgan sana</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>
                     )} />
                     <FormField control={form.control} name="phone" render={({ field }) => (
                       <FormItem><FormLabel>Telefon</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                     )} />
                   </div>
                 )}
                 {isReceptionist && (
                   <FormField control={form.control} name="phone" render={({ field }) => (
                    <FormItem><FormLabel>Telefon</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                 )}
                <DialogFooter>
                  <Button type="submit" disabled={createStudent.isPending || updateStudent.isPending}>Saqlash</Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><GraduationCap className="h-5 w-5 text-primary" /> O'quvchilar ro'yxati</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>O'quvchi</TableHead>
                  <TableHead>Guruh</TableHead>
                  <TableHead>Ota-ona</TableHead>
                  <TableHead>Telefon</TableHead>
                  <TableHead className="text-right">Amallar</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={5} className="text-center py-8">Yuklanmoqda...</TableCell></TableRow>
                ) : students?.length === 0 ? (
                  <TableRow><TableCell colSpan={5} className="text-center py-8">O'quvchilar topilmadi.</TableCell></TableRow>
                ) : (
                  students?.map((student) => (
                    <TableRow key={student.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar className="h-8 w-8">
                            <AvatarImage src={student.photoUrl || undefined} />
                            <AvatarFallback>{student.firstName[0]}{student.lastName[0]}</AvatarFallback>
                          </Avatar>
                          <div>
                            <div className="font-bold">{student.firstName} {student.lastName}</div>
                            <div className="text-xs text-muted-foreground">{student.username}</div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        {student.groupName ? (
                          <span className="bg-primary/10 text-primary px-2 py-1 rounded text-xs font-medium">{student.groupName}</span>
                        ) : (
                          <span className="text-muted-foreground text-xs italic">Guruhsiz</span>
                        )}
                      </TableCell>
                      <TableCell className="text-sm">{student.parentName || '-'}</TableCell>
                      <TableCell className="text-sm">{student.phone || '-'}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button variant="ghost" size="icon" onClick={() => handleEdit(student)}>
                            <Edit2 className="h-4 w-4" />
                          </Button>
                          {!isReceptionist && (
                            <Button variant="ghost" size="icon" className="text-destructive" onClick={() => handleDelete(student.id)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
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
