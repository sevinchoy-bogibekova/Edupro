import { useListComplaints, useDeleteComplaint, getListComplaintsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { MessageSquare, Trash2 } from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";

export default function AdminComplaintsPage() {
  const { data: complaints, isLoading } = useListComplaints();
  const deleteComplaint = useDeleteComplaint();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const sorted = [...(complaints ?? [])].sort((a: any, b: any) =>
    (b.createdAt || "").localeCompare(a.createdAt || ""),
  );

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
      <div>
        <h1 className="text-3xl font-serif font-bold tracking-tight">Shikoyatlar</h1>
        <p className="text-muted-foreground mt-1">O'qituvchilar tomonidan bildirilgan barcha shikoyatlar.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5 text-primary" /> Barcha shikoyatlar
          </CardTitle>
          <CardDescription>Kim kimdan shikoyat qilganini shu yerda ko'rishingiz mumkin</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>O'qituvchi</TableHead>
                  <TableHead>O'quvchi</TableHead>
                  <TableHead>Shikoyat matni</TableHead>
                  <TableHead>Sana</TableHead>
                  <TableHead className="text-right">Amallar</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={5} className="text-center py-8">Yuklanmoqda...</TableCell></TableRow>
                ) : !sorted.length ? (
                  <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">Shikoyatlar mavjud emas.</TableCell></TableRow>
                ) : sorted.map((c: any) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{c.teacherName || "—"}</TableCell>
                    <TableCell>{c.studentName || "—"}</TableCell>
                    <TableCell className="max-w-sm">
                      <span className="text-sm">{c.text}</span>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {c.createdAt ? format(new Date(c.createdAt), "dd.MM.yyyy HH:mm") : "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon" className="text-destructive" onClick={() => handleDelete(c.id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
