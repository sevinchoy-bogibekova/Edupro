import { useState } from "react";
import { Link } from "wouter";
import { useGetStudentLeaderboard, useGetTeacherLeaderboard } from "@workspace/api-client-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Trophy, Star, Medal, ArrowLeft, Sun, Moon } from "lucide-react";
import { useTheme } from "@/components/theme-provider";

export default function LeaderboardPage() {
  const { theme, setTheme } = useTheme();
  const { data: students, isLoading: studentsLoading } = useGetStudentLeaderboard();
  const { data: teachers, isLoading: teachersLoading } = useGetTeacherLeaderboard();

  const getRankBadge = (rank: number) => {
    if (rank === 1) return "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-500 border-yellow-200 dark:border-yellow-800 shadow-sm";
    if (rank === 2) return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-700 shadow-sm";
    if (rank === 3) return "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-500 border-orange-200 dark:border-orange-800 shadow-sm";
    return "bg-muted text-muted-foreground border-transparent";
  };

  const getRankIcon = (rank: number) => {
    if (rank === 1) return <Trophy className="h-4 w-4 mr-1" />;
    if (rank === 2) return <Medal className="h-4 w-4 mr-1" />;
    if (rank === 3) return <Medal className="h-4 w-4 mr-1" />;
    return null;
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card/50 backdrop-blur-md sticky top-0 z-50">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <ArrowLeft className="h-4 w-4" />
            <span className="font-serif font-bold text-xl tracking-tight text-foreground">EduPro</span>
          </Link>
          <div className="flex items-center gap-4">
            <Link href="/login" className="text-sm font-medium hover:text-primary transition-colors">Kirish</Link>
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              aria-label="Rejimni almashtirish"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 py-8 space-y-6">
      <div>
        <h1 className="text-3xl font-serif font-bold tracking-tight">Reyting jadvali</h1>
        <p className="text-muted-foreground mt-2">Ta'lim jamoamizdagi yuqori natijalarni tan olish.</p>
      </div>

      <Tabs defaultValue="students" className="w-full">
        <TabsList className="mb-4">
          <TabsTrigger value="students" className="px-6">Eng yaxshi o'quvchilar</TabsTrigger>
          <TabsTrigger value="teachers" className="px-6">Eng yaxshi o'qituvchilar</TabsTrigger>
        </TabsList>
        
        <TabsContent value="students">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-yellow-500" /> O'quvchilar reytingi
              </CardTitle>
              <CardDescription>Reyting balli baholar (70%) va davomat (30%) asosida hisoblanadi</CardDescription>
            </CardHeader>
            <CardContent>
              {studentsLoading ? (
                <div className="space-y-4">
                  {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-16 w-full" />)}
                </div>
              ) : (
                <div className="divide-y rounded-md border">
                  {students?.map((student) => (
                    <div key={student.studentId} className={`flex items-center justify-between p-4 hover:bg-muted/30 transition-colors ${student.rank <= 3 ? 'bg-primary/5' : ''}`}>
                      <div className="flex items-center gap-4">
                        <div className={`w-12 h-8 rounded-full flex items-center justify-center font-bold text-sm border ${getRankBadge(student.rank)}`}>
                          {getRankIcon(student.rank)}
                          #{student.rank}
                        </div>
                        <Avatar className="h-10 w-10 border">
                          <AvatarImage src={student.photoUrl || undefined} />
                          <AvatarFallback>{student.firstName[0]}{student.lastName[0]}</AvatarFallback>
                        </Avatar>
                        <div>
                          <div className="font-medium">{student.firstName} {student.lastName}</div>
                          <div className="text-sm text-muted-foreground">{student.groupName || 'Guruhsiz'}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-6 text-right">
                        <div className="hidden md:block">
                          <div className="font-medium">{student.avgGrade.toFixed(1)}</div>
                          <div className="text-xs text-muted-foreground">O'rtacha baho</div>
                        </div>
                        <div className="hidden sm:block">
                          <div className="font-medium">{student.attendanceRate}%</div>
                          <div className="text-xs text-muted-foreground">Davomat</div>
                        </div>
                        <div>
                          <div className="font-bold text-lg text-primary">{student.score.toFixed(1)}</div>
                          <div className="text-xs text-muted-foreground">Reyting balli</div>
                        </div>
                      </div>
                    </div>
                  ))}
                  {students?.length === 0 && (
                    <div className="p-8 text-center text-muted-foreground">Hozircha o'quvchilar reytingi yo'q.</div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        
        <TabsContent value="teachers">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Star className="h-5 w-5 text-secondary" /> O'qituvchilar reytingi
              </CardTitle>
              <CardDescription>O'quvchilarning o'rtacha bahosi asosida</CardDescription>
            </CardHeader>
            <CardContent>
              {teachersLoading ? (
                <div className="space-y-4">
                  {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-16 w-full" />)}
                </div>
              ) : (
                <div className="divide-y rounded-md border">
                  {teachers?.map((teacher) => (
                    <div key={teacher.teacherId} className={`flex items-center justify-between p-4 hover:bg-muted/30 transition-colors ${teacher.rank <= 3 ? 'bg-secondary/5' : ''}`}>
                      <div className="flex items-center gap-4">
                        <div className={`w-12 h-8 rounded-full flex items-center justify-center font-bold text-sm border ${getRankBadge(teacher.rank)}`}>
                          {getRankIcon(teacher.rank)}
                          #{teacher.rank}
                        </div>
                        <Avatar className="h-10 w-10 border">
                          <AvatarImage src={teacher.photoUrl || undefined} />
                          <AvatarFallback>{teacher.firstName[0]}{teacher.lastName[0]}</AvatarFallback>
                        </Avatar>
                        <div>
                          <div className="font-medium">{teacher.firstName} {teacher.lastName}</div>
                          <div className="text-sm text-muted-foreground">{teacher.subjectName || 'Umumiy'}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-8 text-right">
                        <div className="hidden sm:block">
                          <div className="font-medium">{teacher.groupCount}</div>
                          <div className="text-xs text-muted-foreground">Faol guruhlar</div>
                        </div>
                        <div className="hidden sm:block">
                          <div className="font-medium">{teacher.experienceYears || 0} yil</div>
                          <div className="text-xs text-muted-foreground">Tajriba</div>
                        </div>
                        <div>
                          <div className="font-bold text-lg text-secondary">{teacher.avgStudentScore.toFixed(1)}</div>
                          <div className="text-xs text-muted-foreground">O'quvchi bahosi</div>
                        </div>
                      </div>
                    </div>
                  ))}
                  {teachers?.length === 0 && (
                    <div className="p-8 text-center text-muted-foreground">Hozircha o'qituvchilar reytingi yo'q.</div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      </div>
    </div>
  );
}
