import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useListGroups } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import * as z from "zod";
import { Plus, Trash2, CalendarDays, Clock, MapPin, Pencil } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";

type Meeting = {
  id: number;
  groupId: number;
  groupName: string | null;
  title: string;
  meetingDate: string;
  meetingTime: string;
  location: string | null;
  createdAt: string;
};

const meetingSchema = z.object({
  title: z.string().min(1, "Majlis nomi kiritilishi shart"),
  groupId: z.coerce.number().min(1, "Guruh tanlanishi shart"),
  meetingDate: z.string().min(1, "Sana kiritilishi shart"),
  meetingTime: z.string().min(1, "Soat kiritilishi shart"),
  location: z.string().optional(),
});

const editMeetingSchema = z.object({
  title: z.string().min(1, "Majlis nomi kiritilishi shart"),
  meetingDate: z.string().min(1, "Sana kiritilishi shart"),
  meetingTime: z.string().min(1, "Soat kiritilishi shart"),
  location: z.string().optional(),
});

export default function AdminMeetingsPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Meeting | null>(null);
  const { data: groups } = useListGroups({});

  const { data: meetings, isLoading } = useQuery<Meeting[]>({
    queryKey: ["meetings"],
    queryFn: () => fetch("/api/meetings", { credentials: "include" }).then((r) => r.json()),
  });

  const createMutation = useMutation({
    mutationFn: (data: z.infer<typeof meetingSchema>) =>
      fetch("/api/meetings", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, groupId: Number(data.groupId) }),
      }).then(async (r) => {
        if (!r.ok) throw new Error((await r.json()).error || "Xatolik");
        return r.json();
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["meetings"] });
      toast({ title: "Majlis muvaffaqiyatli yaratildi va ota-onalarga xabar yuborildi" });
      setIsOpen(false);
      form.reset();
    },
    onError: (e: Error) => toast({ title: "Xatolik", description: e.message, variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: z.infer<typeof editMeetingSchema> }) =>
      fetch(`/api/meetings/${id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      }).then(async (r) => {
        if (!r.ok) throw new Error((await r.json()).error || "Xatolik");
        return r.json();
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["meetings"] });
      toast({ title: "Majlis yangilandi" });
      setEditTarget(null);
    },
    onError: (e: Error) => toast({ title: "Xatolik", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const r = await fetch(`/api/meetings/${id}`, { method: "DELETE", credentials: "include" });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "O'chirib bo'lmadi");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["meetings"] });
      toast({ title: "Majlis o'chirildi" });
    },
    onError: (e: Error) => toast({ title: "Xatolik", description: e.message, variant: "destructive" }),
  });

  const form = useForm<z.infer<typeof meetingSchema>>({
    resolver: zodResolver(meetingSchema),
    defaultValues: { title: "", groupId: 0, meetingDate: "", meetingTime: "09:00", location: "" },
  });

  const editForm = useForm<z.infer<typeof editMeetingSchema>>({
    resolver: zodResolver(editMeetingSchema),
    defaultValues: { title: "", meetingDate: "", meetingTime: "09:00", location: "" },
  });

  const openEdit = (m: Meeting) => {
    setEditTarget(m);
    editForm.reset({
      title: m.title,
      meetingDate: m.meetingDate,
      meetingTime: m.meetingTime,
      location: m.location ?? "",
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-serif font-bold tracking-tight">Ota-onalar majlisi</h1>
          <p className="text-muted-foreground mt-1">Ota-onalar majlislarini rejalashtiring va boshqaring.</p>
        </div>
        <Dialog open={isOpen} onOpenChange={(o) => { setIsOpen(o); if (!o) form.reset(); }}>
          <DialogTrigger asChild>
            <Button><Plus className="mr-2 h-4 w-4" /> Majlis qo'shish</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Yangi ota-onalar majlisi</DialogTitle>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit((v) => createMutation.mutate(v))} className="space-y-4">
                <FormField control={form.control} name="title" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Majlis nomi</FormLabel>
                    <FormControl><Input placeholder="Masalan: 1-chorak yakunlari" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="groupId" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Guruh</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value?.toString() || ""}>
                      <FormControl><SelectTrigger><SelectValue placeholder="Guruhni tanlang" /></SelectTrigger></FormControl>
                      <SelectContent>
                        {groups?.map((g) => (
                          <SelectItem key={g.id} value={g.id.toString()}>{g.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField control={form.control} name="meetingDate" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Sana</FormLabel>
                      <FormControl><Input type="date" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="meetingTime" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Soat</FormLabel>
                      <FormControl><Input type="time" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
                <FormField control={form.control} name="location" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Joyi (ixtiyoriy)</FormLabel>
                    <FormControl><Input placeholder="Masalan: 3-sinf xonasi" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <DialogFooter>
                  <Button type="submit" disabled={createMutation.isPending}>
                    {createMutation.isPending ? "Saqlanmoqda..." : "Saqlash"}
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Edit Dialog */}
      <Dialog open={!!editTarget} onOpenChange={(o) => { if (!o) setEditTarget(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Majlisni tahrirlash</DialogTitle>
          </DialogHeader>
          <Form {...editForm}>
            <form onSubmit={editForm.handleSubmit((v) => updateMutation.mutate({ id: editTarget!.id, data: v }))} className="space-y-4">
              <FormField control={editForm.control} name="title" render={({ field }) => (
                <FormItem>
                  <FormLabel>Majlis nomi</FormLabel>
                  <FormControl><Input {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField control={editForm.control} name="meetingDate" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Sana</FormLabel>
                    <FormControl><Input type="date" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={editForm.control} name="meetingTime" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Soat</FormLabel>
                    <FormControl><Input type="time" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>
              <FormField control={editForm.control} name="location" render={({ field }) => (
                <FormItem>
                  <FormLabel>Joyi (ixtiyoriy)</FormLabel>
                  <FormControl><Input placeholder="Masalan: 3-sinf xonasi" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <DialogFooter>
                <Button variant="outline" type="button" onClick={() => setEditTarget(null)}>Bekor</Button>
                <Button type="submit" disabled={updateMutation.isPending}>
                  {updateMutation.isPending ? "Saqlanmoqda..." : "Saqlash"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-primary" /> Barcha majlislar
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="py-8 text-center text-muted-foreground">Yuklanmoqda...</div>
          ) : !meetings?.length ? (
            <div className="py-12 text-center border border-dashed rounded-lg text-muted-foreground">
              Hozircha majlislar yo'q. Yangi majlis qo'shing.
            </div>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Majlis nomi</TableHead>
                    <TableHead>Guruh</TableHead>
                    <TableHead>Sana</TableHead>
                    <TableHead>Soat</TableHead>
                    <TableHead>Joyi</TableHead>
                    <TableHead className="text-right">Amallar</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {meetings.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell className="font-medium">{m.title}</TableCell>
                      <TableCell>{m.groupName || "—"}</TableCell>
                      <TableCell>
                        <span className="flex items-center gap-1">
                          <CalendarDays className="h-3.5 w-3.5 text-muted-foreground" />
                          {format(new Date(m.meetingDate + "T00:00:00"), "dd.MM.yyyy")}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                          {m.meetingTime}
                        </span>
                      </TableCell>
                      <TableCell>
                        {m.location ? (
                          <span className="flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-muted-foreground" />
                            {m.location}
                          </span>
                        ) : "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openEdit(m)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-destructive hover:bg-destructive/10"
                            onClick={() => { if (confirm("O'chirilsinmi?")) deleteMutation.mutate(m.id); }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
