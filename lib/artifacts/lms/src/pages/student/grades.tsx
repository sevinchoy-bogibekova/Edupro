import { useListGrades, useListTests, useListTestSubmissions } from "@workspace/api-client-react";
import { useAuth } from "@/components/auth-provider";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Award, CheckSquare } from "lucide-react";
import { format } from "date-fns";
import { Badge } from "@/components/ui/badge";

function gradeColor(v: number) {
  return v >= 8 ? "text-green-600" : v >= 5 ? "text-yellow-600" : "text-destructive";
}

function testPctColor(v: number) {
  return v >= 80 ? "text-green-600" : v >= 60 ? "text-yellow-600" : "text-destructive";
}

function TestSubmissions({ testId, studentId }: { testId: number; studentId: number }) {
  const { data: submissions } = useListTestSubmissions(testId);
  const mine = submissions?.find((s) => s.studentId === studentId);
  if (!mine) return <span className="text-muted-foreground text-sm">—</span>;
  const pct = mine.totalQuestions ? Math.round((mine.score / mine.totalQuestions) * 100) : 0;
  return (
    <span className={`font-bold font-serif text-lg ${testPctColor(pct)}`}>
      {mine.score}/{mine.totalQuestions}
    </span>
  );
}

export default function StudentGradesPage() {
  const { user } = useAuth();
  const { data: grades, isLoading: gradesLoading } = useListGrades(user?.profileId ? { studentId: user.profileId } : {});
  const { data: tests, isLoading: testsLoading } = useListTests({});

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-serif font-bold tracking-tight">Baholar</h1>
        <p className="text-muted-foreground mt-1">Sizning akademik natijalaringiz.</p>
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
              <CardDescription>O'qituvchi tomonidan qo'yilgan baholar</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Fan</TableHead>
                      <TableHead>Baho</TableHead>
                      <TableHead>Sana</TableHead>
                      <TableHead>Izoh</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {gradesLoading ? (
                      <TableRow><TableCell colSpan={4} className="text-center py-8">Yuklanmoqda...</TableCell></TableRow>
                    ) : !grades?.length ? (
                      <TableRow><TableCell colSpan={4} className="text-center py-8 text-muted-foreground">Hozircha baholar yo'q.</TableCell></TableRow>
                    ) : grades.map((g) => (
                      <TableRow key={g.id}>
                        <TableCell className="font-medium">{g.subjectName}</TableCell>
                        <TableCell>
                          <span className={`font-bold font-serif text-xl ${gradeColor(g.value)}`}>
                            {g.value}
                          </span>
                        </TableCell>
                        <TableCell className="text-muted-foreground text-sm">
                          {format(new Date(g.date), "dd.MM.yyyy")}
                        </TableCell>
                        <TableCell className="text-sm italic text-muted-foreground max-w-xs truncate">
                          {g.comment || "—"}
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
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CheckSquare className="h-5 w-5 text-primary" /> Test natijalari
              </CardTitle>
              <CardDescription>Topshirgan testlardagi ballaringiz</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Test nomi</TableHead>
                      <TableHead>Guruh</TableHead>
                      <TableHead>Fan</TableHead>
                      <TableHead>Natija</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {testsLoading ? (
                      <TableRow><TableCell colSpan={4} className="text-center py-8">Yuklanmoqda...</TableCell></TableRow>
                    ) : !tests?.length ? (
                      <TableRow><TableCell colSpan={4} className="text-center py-8 text-muted-foreground">Hozircha testlar yo'q.</TableCell></TableRow>
                    ) : tests.map((t) => (
                      <TableRow key={t.id}>
                        <TableCell className="font-medium">{t.title}</TableCell>
                        <TableCell>
                          <Badge variant="secondary">{t.groupName || "Barcha guruhlar"}</Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground text-sm">{t.subjectName}</TableCell>
                        <TableCell>
                          {user?.profileId ? (
                            <TestSubmissions testId={t.id} studentId={user.profileId} />
                          ) : "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
