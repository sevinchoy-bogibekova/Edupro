import { useState, useEffect } from "react";
import { useParams, useLocation } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ArrowLeft, CheckCircle2, PlayCircle, FileText, AlertCircle,
  Clock, ExternalLink, BookOpen, ChevronRight, Sparkles, Brain,
  Trophy, Loader2,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/components/auth-provider";

function apiFetch(path: string, opts?: RequestInit) {
  return fetch(`/api${path}`, { credentials: "include", headers: { "Content-Type": "application/json" }, ...opts });
}

function getYouTubeEmbedUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtube.com") && u.searchParams.get("v")) {
      return `https://www.youtube.com/embed/${u.searchParams.get("v")}?rel=0`;
    }
    if (u.hostname === "youtu.be") {
      return `https://www.youtube.com/embed${u.pathname}?rel=0`;
    }
    // youtu.be/embed style
    if (u.hostname.includes("youtube.com") && u.pathname.startsWith("/embed/")) {
      return url;
    }
    return null;
  } catch {
    return null;
  }
}

function VideoPlayer({ url }: { url: string }) {
  const embedUrl = getYouTubeEmbedUrl(url);
  if (embedUrl) {
    return (
      <div className="relative w-full rounded-xl overflow-hidden bg-black" style={{ paddingTop: "56.25%" }}>
        <iframe
          src={embedUrl}
          className="absolute inset-0 w-full h-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </div>
    );
  }
  return (
    <div className="rounded-xl border bg-muted/30 p-6 flex flex-col items-center gap-3 text-center">
      <PlayCircle className="w-12 h-12 text-primary opacity-70" />
      <p className="text-sm text-muted-foreground">Videoni ko'rish uchun:</p>
      <a href={url} target="_blank" rel="noopener noreferrer">
        <Button variant="outline" className="gap-2">
          <ExternalLink className="w-4 h-4" /> Videoni ochish
        </Button>
      </a>
    </div>
  );
}

// ── AI Summary Section ─────────────────────────────────────────────

function AiSummarySection({ lessonId }: { lessonId: number }) {
  const [expanded, setExpanded] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: ["lesson-ai", lessonId],
    queryFn: async () => {
      const r = await apiFetch(`/courses/lessons/${lessonId}/ai`);
      if (!r.ok) throw new Error("AI konspekt yuklanmadi");
      return r.json();
    },
    enabled: expanded,
    staleTime: Infinity,
  });

  if (!expanded) {
    return (
      <Card className="border-indigo-200 bg-indigo-50/50 dark:bg-indigo-950/20">
        <CardContent className="p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Sparkles className="w-5 h-5 text-indigo-500 shrink-0" />
            <div>
              <p className="font-medium text-sm">AI konspekti</p>
              <p className="text-xs text-muted-foreground">Dars bo'yicha AI tayyorlagan qisqa konspekt</p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => setExpanded(true)} className="gap-1 shrink-0">
            <Sparkles className="w-3.5 h-3.5 text-indigo-500" /> Ko'rish
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-indigo-200">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Sparkles className="w-4 h-4 text-indigo-500" /> AI konspekti
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex items-center gap-2 py-4 text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span className="text-sm">AI konspekt tayyorlanmoqda...</span>
          </div>
        ) : !data?.summary ? (
          <p className="text-sm text-muted-foreground italic">
            AI konspekt tayyorlanmagan (darsga matn qo'shing yoki API kalitini tekshiring).
          </p>
        ) : (
          <div className="prose prose-sm dark:prose-invert max-w-none whitespace-pre-wrap leading-relaxed text-sm">
            {data.summary}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ── AI Quiz Component ──────────────────────────────────────────────

function AiQuizSection({ lessonId, lessonCompleted }: { lessonId: number; lessonCompleted: boolean }) {
  const { user } = useAuth();
  const [started, setStarted] = useState(false);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [result, setResult] = useState<{ score: number; totalQuestions: number; xpEarned: number } | null>(null);
  const { toast } = useToast();

  const { data: aiData, isLoading: aiLoading } = useQuery({
    queryKey: ["lesson-ai", lessonId],
    queryFn: async () => {
      const r = await apiFetch(`/courses/lessons/${lessonId}/ai`);
      if (!r.ok) throw new Error("AI test yuklanmadi");
      return r.json();
    },
    enabled: started,
    staleTime: Infinity,
  });

  // Check previous submission
  const { data: lesson } = useQuery({
    queryKey: ["lesson", lessonId],
    queryFn: async () => {
      const r = await apiFetch(`/courses/lessons/${lessonId}`);
      if (!r.ok) throw new Error("Dars yuklanmadi");
      return r.json();
    },
    enabled: !!user,
  });

  const prevSubmission = lesson?.quizSubmission;

  const submitMutation = useMutation({
    mutationFn: async () => {
      const answersList = (aiData?.quiz || []).map((_: any, i: number) => answers[i] ?? -1);
      const r = await apiFetch(`/courses/lessons/${lessonId}/quiz/submit`, {
        method: "POST",
        body: JSON.stringify({ answers: answersList }),
      });
      if (!r.ok) throw new Error((await r.json()).error || "Xatolik");
      return r.json();
    },
    onSuccess: (data) => {
      setResult({ score: data.score, totalQuestions: data.totalQuestions, xpEarned: data.xpEarned });
      setSubmitted(true);
    },
    onError: (err: any) => toast({ title: err.message || "Xatolik", variant: "destructive" }),
  });

  if (!lessonCompleted) {
    return (
      <Card className="border-amber-200 bg-amber-50/50 dark:bg-amber-950/20">
        <CardContent className="p-4 flex items-center gap-3">
          <Brain className="w-5 h-5 text-amber-500 shrink-0" />
          <p className="text-sm text-muted-foreground">
            AI testni topshirish uchun avval darsni tugatib, "Darsni tugatish" tugmasini bosing.
          </p>
        </CardContent>
      </Card>
    );
  }

  if (prevSubmission && !submitted) {
    const pct = prevSubmission.totalQuestions ? Math.round((prevSubmission.score / prevSubmission.totalQuestions) * 100) : 0;
    return (
      <Card className="border-green-300 bg-green-50/50 dark:bg-green-950/20">
        <CardContent className="p-5 space-y-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-green-600" />
            <span className="font-semibold text-green-700 dark:text-green-400">AI test allaqachon topshirilgan</span>
          </div>
          <div className="flex items-center gap-4">
            <div>
              <div className="text-2xl font-bold font-serif">{prevSubmission.score}/{prevSubmission.totalQuestions}</div>
              <div className="text-xs text-muted-foreground">to'g'ri javob</div>
            </div>
            <Progress value={pct} className="flex-1 h-3" />
            <div className="text-right">
              <div className="text-lg font-bold text-primary">{pct}%</div>
              <div className="text-xs text-muted-foreground">+{prevSubmission.xpEarned} XP</div>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (submitted && result) {
    const pct = result.totalQuestions ? Math.round((result.score / result.totalQuestions) * 100) : 0;
    return (
      <Card className={`border-2 ${pct >= 60 ? "border-green-400 bg-green-50/50 dark:bg-green-950/20" : "border-destructive/30 bg-destructive/5"}`}>
        <CardContent className="p-6 text-center space-y-3">
          <div className="text-4xl">{pct >= 80 ? "🏆" : pct >= 60 ? "✅" : "📖"}</div>
          <h3 className={`text-xl font-bold font-serif ${pct >= 60 ? "text-green-700 dark:text-green-400" : "text-destructive"}`}>
            {pct >= 80 ? "Ajoyib natija!" : pct >= 60 ? "Yaxshi natija!" : "Ko'proq o'qish kerak"}
          </h3>
          <p className="text-3xl font-bold font-serif">{result.score}/{result.totalQuestions}</p>
          <Progress value={pct} className="h-3 max-w-xs mx-auto" />
          <p className="text-muted-foreground">{pct}% to'g'ri javob</p>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-sm font-medium text-primary">
            <Trophy className="w-4 h-4" /> +{result.xpEarned} XP
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!started) {
    return (
      <Card className="border-indigo-200 bg-indigo-50/50 dark:bg-indigo-950/20">
        <CardContent className="p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Brain className="w-5 h-5 text-indigo-500 shrink-0" />
            <div>
              <p className="font-semibold">AI test</p>
              <p className="text-sm text-muted-foreground">AI yaratgan 10 savol • har bir to'g'ri javob = 10 XP</p>
            </div>
          </div>
          <Button onClick={() => setStarted(true)} className="gap-2 shrink-0">
            <Brain className="w-4 h-4" /> Testni boshlash
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (aiLoading) {
    return (
      <Card>
        <CardContent className="p-6 text-center">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-primary mb-3" />
          <p className="text-muted-foreground text-sm">AI savollar tayyorlanmoqda...</p>
        </CardContent>
      </Card>
    );
  }

  const quiz = aiData?.quiz || [];
  if (!quiz.length) {
    return (
      <Card>
        <CardContent className="p-6 text-center text-muted-foreground">
          AI test tayyorlanmadi (API kalitini tekshiring).
        </CardContent>
      </Card>
    );
  }

  const allAnswered = quiz.every((_: any, i: number) => answers[i] !== undefined);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <Brain className="w-5 h-5 text-indigo-500" /> AI testi
        </CardTitle>
        <p className="text-sm text-muted-foreground">{quiz.length} ta savol • har bir to'g'ri javob 10 XP</p>
      </CardHeader>
      <CardContent className="space-y-6">
        {quiz.map((q: any, qIdx: number) => (
          <div key={qIdx} className="space-y-3">
            <p className="font-medium">
              <span className="text-primary font-bold mr-2">{qIdx + 1}.</span>
              {q.question}
            </p>
            <div className="grid grid-cols-1 gap-2">
              {q.options.map((opt: string, oIdx: number) => (
                <button
                  key={oIdx}
                  onClick={() => setAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                  className={`text-left px-4 py-2.5 rounded-lg border text-sm transition-colors ${
                    answers[qIdx] === oIdx
                      ? "border-primary bg-primary/10 text-primary font-medium"
                      : "border-border hover:border-primary/40 hover:bg-muted/30"
                  }`}
                >
                  <span className="font-bold mr-2">{["A", "B", "C", "D"][oIdx]}.</span> {opt}
                </button>
              ))}
            </div>
          </div>
        ))}
        <div className="flex items-center justify-between pt-2">
          <p className="text-xs text-muted-foreground">
            {Object.keys(answers).length}/{quiz.length} ta javob berildi
          </p>
          <Button
            onClick={() => submitMutation.mutate()}
            disabled={!allAnswered || submitMutation.isPending}
            className="gap-2"
          >
            {submitMutation.isPending ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Tekshirilmoqda...</>
            ) : "Javoblarni yuborish"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

// ── Existing Test (linked testId) ──────────────────────────────────

function LessonTest({ testId, lessonCompleted }: { testId: number; lessonCompleted: boolean }) {
  const { user } = useAuth();
  const [started, setStarted] = useState(false);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [result, setResult] = useState<{ score: number; totalQuestions: number } | null>(null);
  const { toast } = useToast();

  const { data: test, isLoading } = useQuery({
    queryKey: ["lesson-test", testId],
    queryFn: () => apiFetch(`/tests/${testId}/take`).then((r) => r.json()),
    enabled: started,
  });

  const { data: submissions } = useQuery({
    queryKey: ["my-test-submission", testId, user?.profileId],
    queryFn: () => apiFetch(`/tests/${testId}/submissions`).then((r) => r.json()),
    enabled: !!user?.profileId,
  });

  const mySubmission = submissions?.find((s: any) => s.studentId === user?.profileId);

  const submitMutation = useMutation({
    mutationFn: async () => {
      const r = await apiFetch(`/tests/${testId}/submit`, {
        method: "POST",
        body: JSON.stringify({ studentId: user!.profileId, answers: Object.values(answers) }),
      });
      if (!r.ok) throw new Error((await r.json()).error || "Xatolik");
      return r.json();
    },
    onSuccess: (data) => {
      setResult({ score: data.score, totalQuestions: data.totalQuestions });
      setSubmitted(true);
    },
    onError: (err: any) => toast({ title: err.message || "Test topshirishda xatolik", variant: "destructive" }),
  });

  if (!lessonCompleted) {
    return (
      <Card className="border-amber-200 bg-amber-50/50 dark:bg-amber-950/20">
        <CardContent className="p-5 flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-amber-500 shrink-0" />
          <p className="text-sm text-muted-foreground">Dars testini topshirish uchun avval darsni tugatib, "Darsni tugatish" tugmasini bosing.</p>
        </CardContent>
      </Card>
    );
  }

  if (mySubmission && !submitted) {
    const pct = mySubmission.totalQuestions ? Math.round((mySubmission.score / mySubmission.totalQuestions) * 100) : 0;
    return (
      <Card className="border-green-300 bg-green-50/50 dark:bg-green-950/20">
        <CardContent className="p-5 space-y-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-green-600" />
            <span className="font-semibold text-green-700 dark:text-green-400">Test allaqachon topshirilgan</span>
          </div>
          <div className="flex items-center gap-4">
            <div>
              <div className="text-2xl font-bold font-serif">{mySubmission.score}/{mySubmission.totalQuestions}</div>
              <div className="text-xs text-muted-foreground">to'g'ri javob</div>
            </div>
            <Progress value={pct} className="flex-1 h-3" />
            <div className="text-lg font-bold text-primary">{pct}%</div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (submitted && result) {
    const pct = result.totalQuestions ? Math.round((result.score / result.totalQuestions) * 100) : 0;
    return (
      <Card className={`border-2 ${pct >= 60 ? "border-green-400 bg-green-50/50 dark:bg-green-950/20" : "border-destructive/30 bg-destructive/5"}`}>
        <CardContent className="p-6 text-center space-y-3">
          <div className="text-4xl">{pct >= 80 ? "🏆" : pct >= 60 ? "✅" : "📖"}</div>
          <p className="text-3xl font-bold font-serif">{result.score}/{result.totalQuestions}</p>
          <Progress value={pct} className="h-3 max-w-xs mx-auto" />
          <p className="text-muted-foreground">{pct}% to'g'ri javob</p>
        </CardContent>
      </Card>
    );
  }

  if (!started) {
    return (
      <Card className="border-primary/20 bg-primary/5">
        <CardContent className="p-5 flex items-center justify-between gap-4">
          <div>
            <p className="font-semibold">Dars testi mavjud</p>
            <p className="text-sm text-muted-foreground mt-0.5">Darsni o'rganib bo'lgach, testni topshiring</p>
          </div>
          <Button onClick={() => setStarted(true)} className="gap-2 shrink-0">
            <ChevronRight className="w-4 h-4" /> Testni boshlash
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (isLoading) return <div className="py-8 text-center text-muted-foreground">Test yuklanmoqda...</div>;
  if (!test?.questions) return <div className="py-6 text-center text-destructive">Test topilmadi</div>;

  const allAnswered = test.questions.every((_: any, i: number) => answers[i] !== undefined);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{test.title}</CardTitle>
        <p className="text-sm text-muted-foreground">{test.questions.length} ta savol</p>
      </CardHeader>
      <CardContent className="space-y-6">
        {test.questions.map((q: any, qIdx: number) => (
          <div key={qIdx} className="space-y-3">
            <p className="font-medium"><span className="text-primary font-bold mr-2">{qIdx + 1}.</span>{q.question}</p>
            <div className="grid grid-cols-1 gap-2">
              {q.options.map((opt: string, oIdx: number) => (
                <button key={oIdx} onClick={() => setAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                  className={`text-left px-4 py-2.5 rounded-lg border text-sm transition-colors ${
                    answers[qIdx] === oIdx ? "border-primary bg-primary/10 text-primary font-medium" : "border-border hover:border-primary/40 hover:bg-muted/30"
                  }`}>
                  <span className="font-bold mr-2">{["A", "B", "C", "D"][oIdx]}.</span> {opt}
                </button>
              ))}
            </div>
          </div>
        ))}
        <div className="flex items-center justify-between pt-2">
          <p className="text-xs text-muted-foreground">{Object.keys(answers).length}/{test.questions.length} ta javob berildi</p>
          <Button onClick={() => submitMutation.mutate()} disabled={!allAnswered || submitMutation.isPending} className="gap-2">
            {submitMutation.isPending ? "Tekshirilmoqda..." : "Javoblarni yuborish"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

// ── Main Page ──────────────────────────────────────────────────────

export default function StudentLessonPage() {
  const { id } = useParams<{ id: string }>();
  const lessonId = parseInt(id ?? "0", 10);
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: lesson, isLoading } = useQuery({
    queryKey: ["lesson", lessonId],
    queryFn: () =>
      apiFetch(`/courses/lessons/${lessonId}`).then((r) => {
        if (!r.ok) throw new Error("Dars topilmadi");
        return r.json();
      }),
    enabled: !!lessonId,
  });

  const completeMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/courses/lessons/${lessonId}/complete`, { method: "POST" }).then((r) => r.json()),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["lesson", lessonId] });
      queryClient.invalidateQueries({ queryKey: ["student-course"] });
      if (data.alreadyCompleted) {
        toast({ title: "Bu dars allaqachon tugatilgan" });
      } else {
        toast({ title: `🎉 Dars tugatildi! +${data.xpEarned} XP` });
      }
    },
    onError: () => toast({ title: "Xato yuz berdi", variant: "destructive" }),
  });

  if (isLoading) {
    return (
      <div className="max-w-3xl mx-auto space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="w-full rounded-xl" style={{ height: 400 }} />
        <Skeleton className="h-40 rounded-xl" />
      </div>
    );
  }

  if (!lesson) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4">
        <AlertCircle className="w-12 h-12 text-muted-foreground" />
        <p className="text-muted-foreground">Dars topilmadi</p>
        <Button variant="outline" onClick={() => navigate("/student/courses")}>Kurslarga qaytish</Button>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => navigate("/student/courses")} className="gap-1.5">
          <ArrowLeft className="w-4 h-4" /> Kurslarga qaytish
        </Button>
      </div>

      {/* Header */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {lesson.isCompleted && (
            <Badge className="bg-green-100 text-green-700 dark:bg-green-900/30 gap-1">
              <CheckCircle2 className="w-3 h-3" /> Tugatilgan
            </Badge>
          )}
          {lesson.isOnline && <Badge variant="secondary">Onlayn dars</Badge>}
          {lesson.durationMin && (
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              <Clock className="w-3 h-3" /> {lesson.durationMin} daqiqa
            </span>
          )}
        </div>
        <h1 className="text-2xl font-bold font-serif">{lesson.title}</h1>
        {lesson.description && <p className="text-muted-foreground">{lesson.description}</p>}
      </div>

      {/* Video */}
      {lesson.videoUrl && <VideoPlayer url={lesson.videoUrl} />}

      {/* AI Summary */}
      <AiSummarySection lessonId={lessonId} />

      {/* Text content */}
      {lesson.textContent && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="w-4 h-4 text-primary" /> Dars matni
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="prose prose-sm dark:prose-invert max-w-none whitespace-pre-wrap leading-relaxed">
              {lesson.textContent}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Complete button */}
      {!lesson.isCompleted ? (
        <Card className="border-primary/20">
          <CardContent className="p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <BookOpen className="w-5 h-5 text-primary shrink-0" />
              <div>
                <p className="font-medium">Darsni tugatdingizmi?</p>
                <p className="text-sm text-muted-foreground">Video va matnni o'rganib bo'lgach, tugating</p>
              </div>
            </div>
            <Button
              onClick={() => completeMutation.mutate()}
              disabled={completeMutation.isPending}
              className="gap-2 shrink-0"
            >
              <CheckCircle2 className="w-4 h-4" />
              {completeMutation.isPending ? "Saqlanmoqda..." : "Darsni tugatish"}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="flex items-center gap-2 p-4 rounded-xl bg-green-50 dark:bg-green-950/20 border border-green-200">
          <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0" />
          <p className="text-sm font-medium text-green-700 dark:text-green-400">Dars muvaffaqiyatli tugatildi!</p>
        </div>
      )}

      {/* Linked test (from testId) */}
      {lesson.testId && (
        <div className="space-y-2">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-primary" /> Dars testi
          </h2>
          <LessonTest testId={lesson.testId} lessonCompleted={!!lesson.isCompleted} />
        </div>
      )}

      {/* AI generated quiz (always shown after lesson completion) */}
      <div className="space-y-2">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Brain className="w-5 h-5 text-indigo-500" /> AI testi (10 XP/savol)
        </h2>
        <AiQuizSection lessonId={lessonId} lessonCompleted={!!lesson.isCompleted} />
      </div>
    </div>
  );
}
