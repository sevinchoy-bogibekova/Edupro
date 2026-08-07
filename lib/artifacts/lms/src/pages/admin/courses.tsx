import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useListGroups } from "@workspace/api-client-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Plus, Edit2, Trash2, BookOpen, ChevronDown, ChevronRight, Video,
  Wifi, MapPin, Layers, GripVertical, Link2, Lock, Unlock, Clock
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

function apiFetch(path: string, opts?: RequestInit) {
  return fetch(`/api${path}`, { credentials: "include", headers: { "Content-Type": "application/json" }, ...opts });
}

function useCoursesAll() {
  return useQuery({
    queryKey: ["courses-all"],
    queryFn: () => apiFetch("/courses/all").then((r) => r.json()),
  });
}

// ─── Lesson Dialog ───────────────────────────────────────────────
function LessonDialog({
  moduleId, lesson, onClose,
}: { moduleId: number; lesson?: any; onClose: () => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [title, setTitle] = useState(lesson?.title ?? "");
  const [description, setDescription] = useState(lesson?.description ?? "");
  const [durationMin, setDurationMin] = useState(String(lesson?.durationMin ?? 45));
  const [videoUrl, setVideoUrl] = useState(lesson?.videoUrl ?? "");
  const [textContent, setTextContent] = useState(lesson?.textContent ?? "");
  const [testId, setTestId] = useState(lesson?.testId ? String(lesson.testId) : "");
  const [isOnline, setIsOnline] = useState(lesson?.isOnline ?? false);
  const [isLocked, setIsLocked] = useState(lesson?.isLocked ?? false);
  const [saving, setSaving] = useState(false);

  const { data: tests } = useQuery({
    queryKey: ["tests-for-lesson"],
    queryFn: () => apiFetch("/tests").then((r) => r.json()),
  });

  const save = async () => {
    if (!title.trim()) { toast({ title: "Dars nomini kiriting", variant: "destructive" }); return; }
    setSaving(true);
    try {
      const body = {
        title: title.trim(),
        description: description || null,
        durationMin: parseInt(durationMin) || 45,
        videoUrl: videoUrl || null,
        textContent: textContent || null,
        testId: testId ? parseInt(testId) : null,
        isOnline,
        isLocked,
      };
      if (lesson) {
        await apiFetch(`/courses/lessons/${lesson.id}`, { method: "PATCH", body: JSON.stringify(body) });
        toast({ title: "✅ Dars yangilandi" });
      } else {
        await apiFetch(`/courses/modules/${moduleId}/lessons`, { method: "POST", body: JSON.stringify(body) });
        toast({ title: "✅ Dars qo'shildi" });
      }
      qc.invalidateQueries({ queryKey: ["courses-all"] });
      onClose();
    } catch { toast({ title: "Xatolik", variant: "destructive" }); }
    setSaving(false);
  };

  return (
    <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
      <DialogHeader><DialogTitle>{lesson ? "Darsni tahrirlash" : "Yangi dars"}</DialogTitle></DialogHeader>
      <div className="space-y-4 py-2">
        <div><Label>Dars nomi *</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Masalan: 1-dars: Kirish" className="mt-1" /></div>
        <div><Label>Qisqa tavsif</Label><Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Dars haqida qisqacha..." className="mt-1 min-h-[60px]" /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>Davomiyligi (daqiqa)</Label><Input type="number" value={durationMin} onChange={(e) => setDurationMin(e.target.value)} min="1" className="mt-1" /></div>
        </div>
        <div>
          <Label className="flex items-center gap-1"><Link2 className="h-3.5 w-3.5" /> Video havolasi (YouTube yoki boshqa)</Label>
          <Input value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="https://youtube.com/watch?v=..." className="mt-1" />
        </div>
        <div>
          <Label className="flex items-center gap-1 mb-1">
            <GripVertical className="h-3.5 w-3.5" /> Dars matni (yozma shakl — video ostida ko'rsatiladi)
          </Label>
          <Textarea
            value={textContent}
            onChange={(e) => setTextContent(e.target.value)}
            placeholder="Dars bo'yicha batafsil matn, ta'riflar, misollar, formulalar..."
            className="min-h-[160px] font-mono text-sm"
          />
        </div>
        <div>
          <Label className="flex items-center gap-1 mb-1">
            <Layers className="h-3.5 w-3.5" /> Dars testi (ixtiyoriy — dars tugagach o'quvchi topshiradi)
          </Label>
          <Select value={testId} onValueChange={setTestId}>
            <SelectTrigger><SelectValue placeholder="Test tanlang (ixtiyoriy)" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="">— Test yo'q —</SelectItem>
              {(tests ?? []).map((t: any) => (
                <SelectItem key={t.id} value={String(t.id)}>
                  {t.title} ({t.questionCount} savol)
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center justify-between rounded-lg border p-3">
          <div className="flex items-center gap-2"><Wifi className="h-4 w-4 text-blue-500" /><Label className="cursor-pointer">Onlayn dars</Label></div>
          <Switch checked={isOnline} onCheckedChange={setIsOnline} />
        </div>
        <div className="flex items-center justify-between rounded-lg border p-3">
          <div className="flex items-center gap-2"><Lock className="h-4 w-4 text-amber-500" /><Label className="cursor-pointer">Qulflangan</Label></div>
          <Switch checked={isLocked} onCheckedChange={setIsLocked} />
        </div>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Bekor</Button>
        <Button onClick={save} disabled={saving}>Saqlash</Button>
      </DialogFooter>
    </DialogContent>
  );
}

// ─── Module Dialog ────────────────────────────────────────────────
function ModuleDialog({ courseId, mod, onClose }: { courseId: number; mod?: any; onClose: () => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [title, setTitle] = useState(mod?.title ?? "");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!title.trim()) { toast({ title: "Modul nomini kiriting", variant: "destructive" }); return; }
    setSaving(true);
    try {
      if (mod) {
        await apiFetch(`/courses/modules/${mod.id}`, { method: "PATCH", body: JSON.stringify({ title: title.trim() }) });
        toast({ title: "✅ Modul yangilandi" });
      } else {
        await apiFetch(`/courses/${courseId}/modules`, { method: "POST", body: JSON.stringify({ title: title.trim(), order: 0 }) });
        toast({ title: "✅ Modul qo'shildi" });
      }
      qc.invalidateQueries({ queryKey: ["courses-all"] });
      onClose();
    } catch { toast({ title: "Xatolik", variant: "destructive" }); }
    setSaving(false);
  };

  return (
    <DialogContent>
      <DialogHeader><DialogTitle>{mod ? "Modulni tahrirlash" : "Yangi modul"}</DialogTitle></DialogHeader>
      <div className="py-2">
        <Label>Modul nomi *</Label>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Masalan: 1-Modul: Asoslar" className="mt-1" />
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Bekor</Button>
        <Button onClick={save} disabled={saving}>Saqlash</Button>
      </DialogFooter>
    </DialogContent>
  );
}

// ─── Course Dialog ────────────────────────────────────────────────
function CourseDialog({ groups, course, onClose }: { groups: any[]; course?: any; onClose: () => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [title, setTitle] = useState(course?.title ?? "");
  const [description, setDescription] = useState(course?.description ?? "");
  const [imageUrl, setImageUrl] = useState(course?.imageUrl ?? "");
  // Multi-group selection
  const [selectedGroupIds, setSelectedGroupIds] = useState<number[]>(
    course?.groupIds ?? (course?.groupId ? [course.groupId] : [])
  );
  const [saving, setSaving] = useState(false);

  const toggleGroup = (gId: number) => {
    setSelectedGroupIds((prev) =>
      prev.includes(gId) ? prev.filter((id) => id !== gId) : [...prev, gId]
    );
  };

  const save = async () => {
    if (!title.trim()) { toast({ title: "Kurs nomini kiriting", variant: "destructive" }); return; }
    setSaving(true);
    try {
      const body = {
        title: title.trim(),
        description: description || null,
        imageUrl: imageUrl || null,
        groupIds: selectedGroupIds,
      };
      if (course) {
        await apiFetch(`/courses/${course.id}`, { method: "PATCH", body: JSON.stringify(body) });
        toast({ title: "✅ Kurs yangilandi" });
      } else {
        await apiFetch("/courses", { method: "POST", body: JSON.stringify(body) });
        toast({ title: "✅ Kurs yaratildi" });
      }
      qc.invalidateQueries({ queryKey: ["courses-all"] });
      onClose();
    } catch { toast({ title: "Xatolik", variant: "destructive" }); }
    setSaving(false);
  };

  return (
    <DialogContent className="max-w-lg">
      <DialogHeader><DialogTitle>{course ? "Kursni tahrirlash" : "Yangi kurs"}</DialogTitle></DialogHeader>
      <div className="space-y-4 py-2">
        <div><Label>Kurs nomi *</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Masalan: Matematika kursi" className="mt-1" /></div>
        <div>
          <Label className="mb-2 block">Guruhlar (bir yoki bir nechta tanlang)</Label>
          <div className="max-h-44 overflow-y-auto space-y-1 rounded-lg border p-2">
            {groups.length === 0 && <p className="text-sm text-muted-foreground px-2 py-1">Guruhlar mavjud emas</p>}
            {groups.map((g: any) => (
              <label key={g.id} className="flex items-center gap-2 rounded px-2 py-1.5 hover:bg-muted cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedGroupIds.includes(g.id)}
                  onChange={() => toggleGroup(g.id)}
                  className="accent-primary"
                />
                <span className="text-sm">{g.name}</span>
                {g.subjectName && <span className="text-xs text-muted-foreground ml-auto">{g.subjectName}</span>}
              </label>
            ))}
          </div>
          {selectedGroupIds.length > 0 && (
            <p className="text-xs text-muted-foreground mt-1">{selectedGroupIds.length} ta guruh tanlandi</p>
          )}
        </div>
        <div><Label>Tavsif</Label><Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Kurs haqida..." className="mt-1" /></div>
        <div><Label>Rasm URL</Label><Input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://..." className="mt-1" /></div>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Bekor</Button>
        <Button onClick={save} disabled={saving}>Saqlash</Button>
      </DialogFooter>
    </DialogContent>
  );
}

// ─── Main Page ────────────────────────────────────────────────────
export default function AdminCoursesPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data: courses, isLoading } = useCoursesAll();
  const { data: groups } = useListGroups();
  const [courseDialog, setCourseDialog] = useState<{ open: boolean; course?: any }>({ open: false });
  const [moduleDialog, setModuleDialog] = useState<{ open: boolean; courseId?: number; mod?: any }>({ open: false });
  const [lessonDialog, setLessonDialog] = useState<{ open: boolean; moduleId?: number; lesson?: any }>({ open: false });
  const [openCourses, setOpenCourses] = useState<Set<number>>(new Set());
  const [openModules, setOpenModules] = useState<Set<number>>(new Set());

  const deleteCourse = async (id: number) => {
    if (!confirm("Kursni o'chirasizmi?")) return;
    await apiFetch(`/courses/${id}`, { method: "DELETE" });
    qc.invalidateQueries({ queryKey: ["courses-all"] });
    toast({ title: "Kurs o'chirildi" });
  };
  const deleteModule = async (id: number) => {
    if (!confirm("Modulni o'chirasizmi?")) return;
    await apiFetch(`/courses/modules/${id}`, { method: "DELETE" });
    qc.invalidateQueries({ queryKey: ["courses-all"] });
    toast({ title: "Modul o'chirildi" });
  };
  const deleteLesson = async (id: number) => {
    if (!confirm("Darsni o'chirasizmi?")) return;
    await apiFetch(`/courses/lessons/${id}`, { method: "DELETE" });
    qc.invalidateQueries({ queryKey: ["courses-all"] });
    toast({ title: "Dars o'chirildi" });
  };

  const toggleCourse = (id: number) => setOpenCourses((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const toggleModule = (id: number) => setOpenModules((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-serif font-bold tracking-tight">Kurslar boshqaruvi</h1>
          <p className="text-muted-foreground mt-1">Kurslar, modullar va darslarni boshqaring.</p>
        </div>
        <Button className="gap-2" onClick={() => setCourseDialog({ open: true })}>
          <Plus className="h-4 w-4" /> Kurs qo'shish
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => <Card key={i}><CardContent className="p-6 h-20 animate-pulse bg-muted/30 rounded" /></Card>)}
        </div>
      ) : !courses?.length ? (
        <Card className="border-dashed">
          <CardContent className="p-12 text-center">
            <BookOpen className="h-12 w-12 text-muted-foreground mx-auto mb-4 opacity-40" />
            <h3 className="text-lg font-medium mb-1">Kurslar yo'q</h3>
            <p className="text-muted-foreground mb-4">Yangi kurs yarating va modullar qo'shing.</p>
            <Button onClick={() => setCourseDialog({ open: true })}><Plus className="h-4 w-4 mr-2" /> Kurs qo'shish</Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {courses.map((course: any) => (
            <Card key={course.id} className="overflow-hidden">
              {/* Course header */}
              <div
                className="flex items-center gap-3 p-4 cursor-pointer hover:bg-muted/30 transition-colors"
                onClick={() => toggleCourse(course.id)}
              >
                {openCourses.has(course.id) ? <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" /> : <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />}
                <BookOpen className="h-5 w-5 text-primary shrink-0" />
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold truncate">{course.title}</h3>
                  <p className="text-xs text-muted-foreground">{course.groupName || "Guruh belgilanmagan"} • {course.modules?.length ?? 0} modul</p>
                </div>
                <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                  <Button variant="outline" size="sm" className="h-8" onClick={() => setCourseDialog({ open: true, course })}>
                    <Edit2 className="h-3.5 w-3.5" />
                  </Button>
                  <Button variant="outline" size="sm" className="h-8 text-destructive hover:text-destructive" onClick={() => deleteCourse(course.id)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                  <Button variant="outline" size="sm" className="h-8 gap-1" onClick={() => setModuleDialog({ open: true, courseId: course.id })}>
                    <Plus className="h-3.5 w-3.5" /> Modul
                  </Button>
                </div>
              </div>

              {/* Modules */}
              {openCourses.has(course.id) && (
                <div className="border-t bg-muted/10">
                  {!course.modules?.length ? (
                    <div className="p-6 text-center text-sm text-muted-foreground">
                      Hali modullar yo'q.
                      <Button variant="link" size="sm" className="ml-2" onClick={() => setModuleDialog({ open: true, courseId: course.id })}>
                        <Plus className="h-3.5 w-3.5 mr-1" /> Modul qo'shish
                      </Button>
                    </div>
                  ) : (
                    course.modules.map((mod: any) => (
                      <div key={mod.id} className="border-b last:border-0">
                        {/* Module header */}
                        <div
                          className="flex items-center gap-3 px-6 py-3 cursor-pointer hover:bg-muted/20 transition-colors"
                          onClick={() => toggleModule(mod.id)}
                        >
                          {openModules.has(mod.id) ? <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" /> : <ChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />}
                          <Layers className="h-4 w-4 text-indigo-500 shrink-0" />
                          <div className="flex-1 min-w-0">
                            <span className="font-medium text-sm">{mod.title}</span>
                            <span className="text-xs text-muted-foreground ml-2">{mod.lessons?.length ?? 0} dars</span>
                          </div>
                          <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                            <Button variant="ghost" size="sm" className="h-7" onClick={() => setModuleDialog({ open: true, courseId: course.id, mod })}>
                              <Edit2 className="h-3 w-3" />
                            </Button>
                            <Button variant="ghost" size="sm" className="h-7 text-destructive hover:text-destructive" onClick={() => deleteModule(mod.id)}>
                              <Trash2 className="h-3 w-3" />
                            </Button>
                            <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs" onClick={() => setLessonDialog({ open: true, moduleId: mod.id })}>
                              <Plus className="h-3 w-3" /> Dars
                            </Button>
                          </div>
                        </div>

                        {/* Lessons */}
                        {openModules.has(mod.id) && (
                          <div className="ml-12 mr-4 mb-3 space-y-1">
                            {!mod.lessons?.length ? (
                              <p className="text-xs text-muted-foreground py-2 px-2">
                                Darslar yo'q.
                                <Button variant="link" size="sm" className="ml-1 h-auto p-0 text-xs" onClick={() => setLessonDialog({ open: true, moduleId: mod.id })}>
                                  Qo'shish
                                </Button>
                              </p>
                            ) : (
                              mod.lessons.map((lesson: any) => (
                                <div key={lesson.id} className="flex items-center gap-2 bg-background border rounded-lg px-3 py-2">
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="text-sm font-medium truncate">{lesson.title}</span>
                                      {lesson.isOnline && (
                                        <Badge variant="secondary" className="text-[10px] bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 gap-1">
                                          <Wifi className="h-2.5 w-2.5" /> Onlayn
                                        </Badge>
                                      )}
                                      {lesson.isLocked && (
                                        <Badge variant="secondary" className="text-[10px] gap-1">
                                          <Lock className="h-2.5 w-2.5" /> Qulflangan
                                        </Badge>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-3 mt-0.5">
                                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                                        <Clock className="h-3 w-3" /> {lesson.durationMin} daq
                                      </span>
                                      {lesson.videoUrl && (
                                        <a href={lesson.videoUrl} target="_blank" rel="noopener noreferrer"
                                          className="text-xs text-blue-500 hover:underline flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                                          <Video className="h-3 w-3" /> Havola
                                        </a>
                                      )}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => setLessonDialog({ open: true, moduleId: mod.id, lesson })}>
                                      <Edit2 className="h-3 w-3" />
                                    </Button>
                                    <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-destructive hover:text-destructive" onClick={() => deleteLesson(lesson.id)}>
                                      <Trash2 className="h-3 w-3" />
                                    </Button>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* Dialogs */}
      <Dialog open={courseDialog.open} onOpenChange={(o) => !o && setCourseDialog({ open: false })}>
        {courseDialog.open && <CourseDialog groups={groups ?? []} course={courseDialog.course} onClose={() => setCourseDialog({ open: false })} />}
      </Dialog>
      <Dialog open={moduleDialog.open} onOpenChange={(o) => !o && setModuleDialog({ open: false })}>
        {moduleDialog.open && <ModuleDialog courseId={moduleDialog.courseId!} mod={moduleDialog.mod} onClose={() => setModuleDialog({ open: false })} />}
      </Dialog>
      <Dialog open={lessonDialog.open} onOpenChange={(o) => !o && setLessonDialog({ open: false })}>
        {lessonDialog.open && <LessonDialog moduleId={lessonDialog.moduleId!} lesson={lessonDialog.lesson} onClose={() => setLessonDialog({ open: false })} />}
      </Dialog>
    </div>
  );
}
