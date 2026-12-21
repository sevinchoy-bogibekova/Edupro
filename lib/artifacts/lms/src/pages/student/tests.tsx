import { useState } from "react";
import { useListTests, useTakeTest, useSubmitTest } from "@workspace/api-client-react";
import { useAuth } from "@/components/auth-provider";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { CheckSquare, HelpCircle, Trophy, RotateCcw, ChevronRight } from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";

type TestState = "list" | "taking" | "result";

export default function StudentTestsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { data: tests, isLoading } = useListTests({});

  const [state, setState] = useState<TestState>("list");
  const [selectedTestId, setSelectedTestId] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [result, setResult] = useState<{ score: number; totalQuestions: number } | null>(null);

  const { data: testDetail, isLoading: testLoading } = useTakeTest(selectedTestId ?? 0, {
    query: { enabled: !!selectedTestId && state === "taking" } as any,
  });

  const submitTest = useSubmitTest();

  const handleStart = (testId: number) => {
    setSelectedTestId(testId);
    setAnswers({});
    setResult(null);
    setState("taking");
  };

  const handleAnswer = (qIdx: number, optIdx: number) => {
    setAnswers((prev) => ({ ...prev, [qIdx]: optIdx }));
  };

  const handleSubmit = () => {
    if (!testDetail || !selectedTestId) return;
    const unanswered = testDetail.questions.findIndex((_, i) => answers[i] === undefined);
    if (unanswered !== -1) {
      toast({ title: "Barcha savollarga javob bering", description: `${unanswered + 1}-savol javobsiz qoldi.`, variant: "destructive" });
      return;
    }
    const answersArray = testDetail.questions.map((_, i) => answers[i] ?? 0);
    if (!user?.profileId) {
      toast({ title: "Student profili topilmadi", variant: "destructive" });
      return;
    }
    submitTest.mutate(
      { id: selectedTestId, data: { studentId: user.profileId, answers: answersArray } },
      {
        onSuccess: (data) => {
          setResult({ score: data.score, totalQuestions: data.totalQuestions ?? testDetail.questions.length });
          setState("result");
        },
        onError: (err: any) => {
          const msg = err?.response?.data?.error ?? err?.message ?? "";
          if (msg.includes("allaqachon")) {
            toast({ title: "Bu testni allaqachon topshirgansiz", variant: "destructive" });
            handleReturnToList();
          } else {
            toast({ title: "Xatolik yuz berdi", variant: "destructive" });
          }
        },
      },
    );
  };

  const handleReturnToList = () => {
    setState("list");
    setSelectedTestId(null);
    setAnswers({});
    setResult(null);
  };

  if (state === "result" && result) {
    const pct = Math.round((result.score / result.totalQuestions) * 100);
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-6">
        <Card className="w-full max-w-md text-center">
          <CardHeader>
            <div className="mx-auto w-20 h-20 rounded-full flex items-center justify-center mb-4 bg-primary/10">
              <Trophy className={`h-10 w-10 ${pct >= 80 ? "text-yellow-500" : pct >= 60 ? "text-primary" : "text-muted-foreground"}`} />
            </div>
            <CardTitle className="text-2xl font-serif">Test yakunlandi!</CardTitle>
            <CardDescription>Sizning natijangiz</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="text-5xl font-bold font-serif text-primary">{result.score}/{result.totalQuestions}</div>
            <Progress value={pct} className="h-3" />
            <div className="text-2xl font-semibold">
              <span className={pct >= 80 ? "text-green-600" : pct >= 60 ? "text-yellow-600" : "text-destructive"}>
                {pct}%
              </span>
            </div>
            <p className="text-muted-foreground text-sm">
              {pct >= 80 ? "A'lo natija! 🎉" : pct >= 60 ? "Yaxshi natija!" : "Ko'proq o'qish kerak."}
            </p>
          </CardContent>
          <CardFooter>
            <Button className="w-full" onClick={handleReturnToList}>
              <RotateCcw className="mr-2 h-4 w-4" /> Testlar ro'yxatiga qaytish
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  if (state === "taking") {
    if (testLoading) {
      return <div className="py-12 text-center text-muted-foreground">Yuklanmoqda...</div>;
    }
    if (!testDetail) {
      return (
        <div className="py-12 text-center space-y-4">
          <p className="text-destructive">Test ma'lumotlari yuklanmadi. Qaytadan urinib ko'ring.</p>
          <button onClick={handleReturnToList} className="text-sm text-primary underline">Ro'yxatga qaytish</button>
        </div>
      );
    }
    const answered = Object.keys(answers).length;
    const total = testDetail.questions.length;
    return (
      <div className="space-y-6 max-w-2xl mx-auto">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-serif font-bold">{testDetail.title}</h1>
            <p className="text-sm text-muted-foreground">{answered}/{total} savol javoblandi</p>
          </div>
          <Button variant="outline" onClick={handleReturnToList}>Bekor qilish</Button>
        </div>
        <Progress value={total > 0 ? (answered / total) * 100 : 0} className="h-2" />
        <div className="space-y-4">
          {testDetail.questions.map((q, qIdx) => (
            <Card key={qIdx} className={answers[qIdx] !== undefined ? "border-primary/30" : ""}>
              <CardContent className="pt-5 space-y-3">
                <p className="font-medium">
                  <span className="text-primary font-bold mr-2">{qIdx + 1}.</span>
                  {q.question}
                </p>
                <div className="grid gap-2">
                  {q.options.map((opt, oIdx) => (
                    <button
                      key={oIdx}
                      onClick={() => handleAnswer(qIdx, oIdx)}
                      className={`w-full text-left px-4 py-2.5 rounded-lg border text-sm transition-colors ${
                        answers[qIdx] === oIdx
                          ? "bg-primary text-primary-foreground border-primary"
                          : "hover:bg-muted/50 border-border"
                      }`}
                    >
                      <span className="font-bold mr-2">{String.fromCharCode(65 + oIdx)}.</span>
                      {opt}
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
        <div className="flex justify-end pt-2">
          <Button
            size="lg"
            onClick={handleSubmit}
            disabled={submitTest.isPending}
            className="px-8"
          >
            {submitTest.isPending ? "Yuborilmoqda..." : "Testni topshirish"}
            <ChevronRight className="ml-2 h-4 w-4" />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-serif font-bold tracking-tight">Testlar</h1>
        <p className="text-muted-foreground mt-1">
          Barcha guruhlar uchun testlar. Har bir testni bir marta ishlashingiz mumkin.
        </p>
      </div>
      {isLoading ? (
        <div className="py-8 text-center text-muted-foreground">Yuklanmoqda...</div>
      ) : !tests?.length ? (
        <div className="py-12 text-center border border-dashed rounded-lg text-muted-foreground">
          {(tests as any)?.error ? "Testlar yuklanmadi. Sahifani yangilang." : "Hozircha testlar mavjud emas."}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {tests.map((t) => (
            <Card key={t.id} className="hover:shadow-md transition-shadow flex flex-col">
              <CardHeader className="pb-3 flex-1">
                <CardTitle className="text-base leading-snug">{t.title}</CardTitle>
                <CardDescription>
                  <div className="flex flex-wrap gap-2 mt-1">
                    <Badge variant="secondary">{t.groupName || "Barcha guruhlar"}</Badge>
                    <Badge variant="outline">{t.subjectName}</Badge>
                    {(t.authorName || t.teacherName) && (
                      <Badge variant="outline">{t.authorName || t.teacherName}</Badge>
                    )}
                  </div>
                </CardDescription>
              </CardHeader>
              <CardContent className="pb-4">
                <div className="flex items-center gap-1 text-sm text-muted-foreground mb-4">
                  <HelpCircle className="h-3.5 w-3.5" />
                  {t.questionCount} ta savol
                </div>
                <Button className="w-full" onClick={() => handleStart(t.id)}>
                  <CheckSquare className="mr-2 h-4 w-4" /> Boshlash
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
