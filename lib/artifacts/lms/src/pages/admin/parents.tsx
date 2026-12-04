import { useState } from "react";
import { useListParents, useCreateParent, useUpdateParent, useDeleteParent, getListParentsQueryKey } from "@workspace/api-client-react";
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
import { Plus, Edit2, Trash2, Users } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cleanPayload } from "@/lib/form-utils";

const parentSchema = z.object({
  firstName: z.string().min(1, "First name required"),
  lastName: z.string().min(1, "Last name required"),
  username: z.string().optional(),
  password: z.string().optional(),
  phone: z.string().optional(),
});

export default function AdminParentsPage() {
  const { data: parents, isLoading } = useListParents();
  const createParent = useCreateParent();
  const updateParent = useUpdateParent();
  const deleteParent = useDeleteParent();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  
  const form = useForm<z.infer<typeof parentSchema>>({
    resolver: zodResolver(parentSchema),
    defaultValues: { firstName: "", lastName: "", username: "", password: "", phone: "" },
  });

  const onSubmit = (values: z.infer<typeof parentSchema>) => {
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
      updateParent.mutate({ id: editingId, data: cleanPayload(updateData) as any }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListParentsQueryKey() });
          toast({ title: "Ota-ona yangilandi" });
          setIsCreateOpen(false);
          setEditingId(null);
        },
        onError: (err: any) => {
          toast({ title: "Xatolik", description: err?.data?.error || err?.message || "Yangilab bo'lmadi", variant: "destructive" });
        }
      });
    } else {
      createParent.mutate({ data: cleanPayload(values as any) as any }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListParentsQueryKey() });
          toast({ title: "Ota-ona qo'shildi" });
          setIsCreateOpen(false);
          form.reset();
        },
        onError: (err: any) => {
          toast({ title: "Xatolik", description: err?.data?.error || err?.message || "Qo'shib bo'lmadi", variant: "destructive" });
        }
      });
    }
  };

  const handleEdit = (parent: any) => {
    form.reset({ 
      firstName: parent.firstName,
      lastName: parent.lastName,
      username: parent.username || "",
      password: "", 
      phone: parent.phone || ""
    });
    setEditingId(parent.id);
    setIsCreateOpen(true);
  };

  const handleDelete = (id: number) => {
    if (confirm("Bu ota-onani o'chirishni tasdiqlaysizmi?")) {
      deleteParent.mutate({ id }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListParentsQueryKey() });
          toast({ title: "Ota-ona o'chirildi" });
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
          <h1 className="text-3xl font-serif font-bold tracking-tight">Ota-onalar</h1>
          <p className="text-muted-foreground mt-1">Ota-ona akkauntlari va ularning kirish huquqlarini boshqarish.</p>
        </div>
        <Dialog open={isCreateOpen} onOpenChange={(open) => {
          setIsCreateOpen(open);
          if (!open) { setEditingId(null); form.reset({ firstName: "", lastName: "", username: "", password: "", phone: "" }); }
        }}>
          <DialogTrigger asChild>
            <Button><Plus className="mr-2 h-4 w-4" /> Ota-ona qo'shish</Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>{editingId ? "Ota-onani tahrirlash" : "Yangi ota-ona"}</DialogTitle>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField control={form.control} name="firstName" render={({ field }) => (
                    <FormItem><FormLabel>Ismi</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                  )}/>
                  <FormField control={form.control} name="lastName" render={({ field }) => (
                    <FormItem><FormLabel>Familiyasi</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                  )}/>
                </div>
                {!editingId && (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <FormField control={form.control} name="username" render={({ field }) => (
                      <FormItem><FormLabel>Login</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                    )}/>
                    <FormField control={form.control} name="password" render={({ field }) => (
                      <FormItem><FormLabel>Parol</FormLabel><FormControl><Input type="password" {...field} /></FormControl><FormMessage /></FormItem>
                    )}/>
                  </div>
                )}
                <FormField control={form.control} name="phone" render={({ field }) => (
                  <FormItem><FormLabel>Telefon</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                )}/>
                <DialogFooter>
                  <Button type="submit" disabled={createParent.isPending || updateParent.isPending}>Saqlash</Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Users className="h-5 w-5 text-primary" /> Ro'yxatdagi ota-onalar</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ota-ona</TableHead>
                  <TableHead>Login</TableHead>
                  <TableHead>Aloqa</TableHead>
                  <TableHead>Farzandlari</TableHead>
                  <TableHead className="text-right">Amallar</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={5} className="text-center py-8">Yuklanmoqda...</TableCell></TableRow>
                ) : parents?.length === 0 ? (
                  <TableRow><TableCell colSpan={5} className="text-center py-8">Ota-onalar topilmadi.</TableCell></TableRow>
                ) : (
                  parents?.map((parent) => (
                    <TableRow key={parent.id}>
                      <TableCell className="font-bold">{parent.firstName} {parent.lastName}</TableCell>
                      <TableCell className="text-muted-foreground">{parent.username}</TableCell>
                      <TableCell>{parent.phone || '-'}</TableCell>
                      <TableCell>
                        <div className="flex gap-1 flex-wrap">
                          {parent.children?.length > 0 ? parent.children.map(child => (
                            <span key={child.id} className="bg-muted px-2 py-0.5 rounded text-xs font-medium">
                              {child.firstName}
                            </span>
                          )) : <span className="text-muted-foreground italic text-xs">Yo'q</span>}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button variant="ghost" size="icon" onClick={() => handleEdit(parent)}>
                            <Edit2 className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" className="text-destructive" onClick={() => handleDelete(parent.id)}>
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
