import { useState } from "react";
import {
  useListGrades, useCreateGrade, useUpdateGrade, useDeleteGrade,
  useListStudents, useListSubjects, useListTests, useListTestSubmissions,
  getListGradesQueryKey, getListTestsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Plus, Edit2, Trash2, Award, CheckSquare } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { useAuth } from "@/components/auth-provider";
import { Badge } from "@/components/ui/badge";

const gradeSchema = z.object({
  studentId: z.coerce.number().min(1, "O'quvchi tanlanishi shart"),
  subjectId: z.coerce.number().min(1, "Fan tanlanishi shart"),
  value: z.coerce.number().min(1, "Baho 1-10 oralig'ida bo'lishi kerak").max(10, "Baho 1-10 oralig'ida bo'lishi kerak"),
  comment: z.string().optional(),
  date: z.string().min(1, "Sana kiritilishi shart"),
});

function gradeColor(v: number) {
  return v >= 8 ? "text-green-600" : v >= 5 ? "text-yellow-600" : "text-destructive";
}

function TestResultsCard() {
  const { data: tests, isLoading } = useListTests({});

  const TestRow = ({ test }: { test: any }) => {
    const { data: submissions } = useListTestSubmissions(test.id);
    if (!submissions?.length) return null;
    const avg = submissions.reduce((s, r) => s + (r.totalQuestions ? (r.score / r.totalQuestions) * 100 : 0), 0) / submissions.length;
    return (
      <TableRow>
        <TableCell className="font-medium">{test.title}</TableCell>
        <TableCell><Badge variant="secondary">{test.groupName || "Barcha guruhlar"}</Badge></TableCell>
        <TableCell className="text-muted-foreground text-sm">{test.subjectName}</TableCell>
        <TableCell className="text-sm">{submissions.length} ta</TableCell>
        <TableCell>
          <span className={`font-bold font-serif text-lg ${avg >= 80 ? "text-green-600" : avg >= 60 ? "text-yellow-600" : "text-destructive"}`}>
            {avg.toFixed(0)}%
          </span>
        </TableCell>
      </TableRow>
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CheckSquare className="h-5 w-5 text-primary" /> Test natijalari
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Test nomi</TableHead>
                <TableHead>Guruh</TableHead>
                <TableHead>Fan</TableHead>
                <TableHead>Ishtirokchilar</TableHead>
                <TableHead>O'rt. ball</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={5} className="text-center py-8">Yuklanmoqda...</TableCell></TableRow>
              ) : !tests?.length ? (
                <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">Testlar yo'q.</TableCell></TableRow>
              ) : tests.map((t) => <TestRow key={t.id} test={t} />)}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

export default function TeacherGradesPage() {
  const { user } = useAuth();
  const { data: grades, isLoading } = useListGrades(user?.profileId ? { teacherId: user.profileId } : {});
  const { data: students } = useListStudents({});
  const { data: subjects } = useListSubjects();

  const createGrade = useCreateGrade();
  const updateGrade = useUpdateGrade();
  const deleteGrade = useDeleteGrade();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  const form = useForm<z.infer<typeof gradeSchema>>({
    resolver: zodResolver(gradeSchema),
    defaultValues: { studentId: 0, subjectId: 0, value: 5, comment: "", date: format(new Date(), "yyyy-MM-dd") },
  });

  const onSubmit = (values: z.infer<typeof gradeSchema>) => {
    if (!user?.profileId) {
      toast({ title: "O'qituvchi profili topilmadi", variant: "destructive" });
      return;
    }
    const payload = { ...values, teacherId: user.profileId };
    if (editingId) {
      updateGrade.mutate({ id: editingId, data: payload }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListGradesQueryKey() });
          toast({ title: "Baho yangilandi" });
          setIsCreateOpen(false); setEditingId(null);
        },
      });
    } else {
      createGrade.mutate({ data: payload }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListGradesQueryKey() });
          toast({ title: "Baho qo'shildi" });
          setIsCreateOpen(false); form.reset({ studentId: 0, subjectId: 0, value: 5, comment: "", date: format(new Date(), "yyyy-MM-dd") });
        },
      });
    }
  };

  const handleEdit = (grade: any) => {
    form.reset({ studentId: grade.studentId, subjectId: grade.subjectId, value: grade.value, comment: grade.comment || "", date: grade.date?.substring(0, 10) || "" });
    setEditingId(grade.id); setIsCreateOpen(true);
  };

  const handleDelete = (id: number) => {
    if (!confirm("Bahoni o'chirishni tasdiqlaysizmi?")) return;
    deleteGrade.mutate({ id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListGradesQueryKey() });
        toast({ title: "Baho o'chirildi" });
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-serif font-bold tracking-tight">Baholar</h1>
          <p className="text-muted-foreground mt-1">Kunlik baholar va test natijalarini boshqaring.</p>
        </div>
        <Dialog open={isCreateOpen} onOpenChange={(open) => {
          setIsCreateOpen(open);
          if (!open) { setEditingId(null); form.reset({ studentId: 0, subjectId: 0, value: 5, comment: "", date: format(new Date(), "yyyy-MM-dd") }); }
        }}>
          <DialogTrigger asChild>
            <Button><Plus className="mr-2 h-4 w-4" /> Baho qo'shish</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editingId ? "Bahoni tahrirlash" : "Baho qo'shish"}</DialogTitle>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField control={form.control} name="studentId" render={({ field }) => (
                  <FormItem>
                    <FormLabel>O'quvchi</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value?.toString() || ""}>
                      <FormControl><SelectTrigger><SelectValue placeholder="O'quvchini tanlang" /></SelectTrigger></FormControl>
                      <SelectContent>
                        {students?.map((s) => <SelectItem key={s.id} value={s.id.toString()}>{s.firstName} {s.lastName}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField control={form.control} name="subjectId" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Fan</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value?.toString() || ""}>
                        <FormControl><SelectTrigger><SelectValue placeholder="Fan tanlang" /></SelectTrigger></FormControl>
                        <SelectContent>
                          {subjects?.map((s) => <SelectItem key={s.id} value={s.id.toString()}>{s.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="date" render={({ field }) => (
                    <FormItem><FormLabel>Sana</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                </div>
                <FormField control={form.control} name="value" render={({ field }) => (
                  <FormItem><FormLabel>Baho (1-10)</FormLabel><FormControl><Input type="number" min={1} max={10} {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={form.control} name="comment" render={({ field }) => (
                  <FormItem><FormLabel>Izoh</FormLabel><FormControl><Textarea {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <DialogFooter>
                  <Button type="submit" disabled={createGrade.isPending || updateGrade.isPending}>Saqlash</Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>

      <Tabs defaultValue="daily">
        <TabsList>
          <TabsTrigger value="daily" className="flex items-center gap-1.5">
            <Award className="h-4 w-4" /> Kunlik baholar
          </TabsTrigger>
          <TabsTrigger value="tests" className="flex items-center gap-1.5">
            <CheckSquare className="h-4 w-4" /> Test ballari
          </TabsTrigger>
        </TabsList>

        <TabsContent value="daily" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Award className="h-5 w-5 text-primary" /> Kunlik baholar
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>O'quvchi</TableHead>
                      <TableHead>Fan</TableHead>
                      <TableHead>Ball</TableHead>
                      <TableHead>Sana</TableHead>
                      <TableHead>Izoh</TableHead>
                      <TableHead className="text-right">Amallar</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {isLoading ? (
                      <TableRow><TableCell colSpan={6} className="text-center py-8">Yuklanmoqda...</TableCell></TableRow>
                    ) : grades?.length === 0 ? (
                      <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Hozircha baholar yo'q.</TableCell></TableRow>
                    ) : grades?.map((grade) => (
                      <TableRow key={grade.id}>
                        <TableCell className="font-medium">{grade.studentName}</TableCell>
                        <TableCell>{grade.subjectName}</TableCell>
                        <TableCell>
                          <span className={`font-bold font-serif text-lg ${gradeColor(grade.value)}`}>
                            {grade.value}
                          </span>
                        </TableCell>
                        <TableCell className="text-muted-foreground text-sm">{format(new Date(grade.date), "dd.MM.yyyy")}</TableCell>
                        <TableCell className="text-sm italic text-muted-foreground max-w-xs truncate">{grade.comment}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button variant="ghost" size="icon" onClick={() => handleEdit(grade)}><Edit2 className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" className="text-destructive" onClick={() => handleDelete(grade.id)}><Trash2 className="h-4 w-4" /></Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="tests" className="mt-4">
          <TestResultsCard />
        </TabsContent>
      </Tabs>
    </div>
  );
}
