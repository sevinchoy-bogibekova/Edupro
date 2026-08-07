import { useState } from "react";
import { useListGroups, useGetGroup, useListAttendance, useMarkAttendanceBulk, useUpdateAttendance, getListAttendanceQueryKey, getGetGroupQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Users, Check, Loader2, Edit2 } from "lucide-react";
import { format } from "date-fns";
import { useAuth } from "@/components/auth-provider";
import { useToast } from "@/hooks/use-toast";

const statusLabel: Record<string, string> = {
  present: 'Keldi',
  absent: 'Kelmadi',
  late: 'Kechikdi',
  excused: 'Sababli',
};

const statusButtons = [
  { key: 'present', label: 'Keldi', activeClass: 'text-green-700' },
  { key: 'late', label: 'Kechikdi', activeClass: 'text-yellow-600' },
  { key: 'absent', label: 'Kelmadi', activeClass: 'text-destructive' },
  { key: 'excused', label: 'Sababli', activeClass: 'text-slate-700' },
];

export default function TeacherAttendancePage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { data: groups, isLoading: groupsLoading } = useListGroups({ teacherId: user?.profileId ?? undefined });
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);
  const [date, setDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
  const [isEditMode, setIsEditMode] = useState(false);
  const [editingStudentId, setEditingStudentId] = useState<number | null>(null);

  const { data: groupDetail, isLoading: groupLoading } = useGetGroup(
    selectedGroupId!,
    { query: { queryKey: getGetGroupQueryKey(selectedGroupId!), enabled: !!selectedGroupId } }
  );
  const { data: attendanceData, isLoading: attendanceLoading } = useListAttendance(
    { groupId: selectedGroupId || undefined, date },
    { query: { queryKey: getListAttendanceQueryKey({ groupId: selectedGroupId || undefined, date }), enabled: !!selectedGroupId && !!date } }
  );

  const markBulk = useMarkAttendanceBulk();
  const updateSingle = useUpdateAttendance();
  const queryClient = useQueryClient();

  const [localRecords, setLocalRecords] = useState<Record<number, string>>({});
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const isAttendanceMarked = attendanceData && attendanceData.length > 0;

  const handleStatusChange = (studentId: number, status: string) => {
    setLocalRecords(prev => ({ ...prev, [studentId]: status }));
  };

  const handleSaveAttendance = () => {
    if (!selectedGroupId || !groupDetail?.students) return;
    const records = groupDetail.students.map(student => ({
      studentId: student.id,
      status: localRecords[student.id] || 'present'
    }));
    markBulk.mutate(
      { data: { groupId: selectedGroupId, date, markedBy: user!.profileId!, records } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListAttendanceQueryKey() });
          toast({ title: "Davomat muvaffaqiyatli saqlandi" });
          setIsEditMode(false);
        },
        onError: () => toast({ title: "Xatolik yuz berdi", variant: "destructive" }),
      }
    );
  };

  const handleUpdateStatus = async (attendanceId: number, studentId: number, newStatus: string) => {
    setUpdatingId(attendanceId);
    updateSingle.mutate(
      { id: attendanceId, data: { status: newStatus } as any },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListAttendanceQueryKey() });
          setEditingStudentId(null);
          toast({ title: "✅ Davomat yangilandi" });
        },
        onError: () => toast({ title: "Xatolik yuz berdi", variant: "destructive" }),
        onSettled: () => setUpdatingId(null),
      }
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-serif font-bold tracking-tight">Davomat</h1>
        <p className="text-muted-foreground mt-1">Darslaringiz uchun kunlik davomatni belgilang yoki tahrirlang.</p>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 items-end sm:items-center">
        <div className="w-full sm:w-[300px]">
          <label className="text-sm font-medium mb-1.5 block">Guruhni tanlang</label>
          <Select
            value={selectedGroupId?.toString() || ""}
            onValueChange={(v) => { setSelectedGroupId(Number(v)); setLocalRecords({}); setIsEditMode(false); setEditingStudentId(null); }}
          >
            <SelectTrigger><SelectValue placeholder="Guruhni tanlang..." /></SelectTrigger>
            <SelectContent>
              {groupsLoading ? (
                <SelectItem value="loading" disabled>Yuklanmoqda...</SelectItem>
              ) : groups?.map(g => (
                <SelectItem key={g.id} value={g.id.toString()}>{g.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="w-full sm:w-[200px]">
          <label className="text-sm font-medium mb-1.5 block">Sana</label>
          <Input
            type="date"
            value={date}
            onChange={(e) => { setDate(e.target.value); setLocalRecords({}); setIsEditMode(false); setEditingStudentId(null); }}
            className="w-full"
          />
        </div>
      </div>

      {selectedGroupId && (
        <Card className="mt-8">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5 text-primary" /> {groupDetail?.name} — Ro'yxat
              </CardTitle>
              <CardDescription>{format(new Date(date), 'dd.MM.yyyy')}</CardDescription>
            </div>

            {isAttendanceMarked ? (
              <div className="flex items-center gap-2">
                {!isEditMode ? (
                  <Button variant="outline" size="sm" onClick={() => setIsEditMode(true)} className="gap-1.5">
                    <Edit2 className="h-3.5 w-3.5" /> Tahrirlash
                  </Button>
                ) : (
                  <div className="bg-amber-100 text-amber-700 px-3 py-1 rounded text-sm font-medium">
                    Tahrirlash rejimi
                  </div>
                )}
                <div className="bg-green-100 text-green-700 px-3 py-1 rounded text-sm font-semibold flex items-center gap-1">
                  <Check className="h-4 w-4" /> Belgilandi
                </div>
              </div>
            ) : groupDetail?.students?.length ? (
              <Button onClick={handleSaveAttendance} disabled={markBulk.isPending}>
                {markBulk.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Davomatni saqlash
              </Button>
            ) : null}
          </CardHeader>

          <CardContent>
            {groupLoading || attendanceLoading ? (
              <div className="space-y-4">
                {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-14" />)}
              </div>
            ) : !groupDetail?.students || groupDetail.students.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground border border-dashed rounded-lg">
                Bu guruhda o'quvchilar yo'q.
              </div>
            ) : (
              <div className="rounded-md border divide-y">
                {groupDetail.students.map(student => {
                  const existingRecord = attendanceData?.find(a => a.studentId === student.id);
                  const currentStatus = localRecords[student.id] || existingRecord?.status || 'present';
                  const isBeingUpdated = updatingId === existingRecord?.id;
                  const isThisStudentEditing = isEditMode && editingStudentId === student.id;

                  return (
                    <div key={student.id} className="flex items-center justify-between p-4 hover:bg-muted/30 transition-colors">
                      <div className="font-medium">{student.firstName} {student.lastName}</div>

                      <div className="flex items-center gap-2">
                        {/* Already marked + not in edit mode: show status badge */}
                        {isAttendanceMarked && !isEditMode && (
                          <div className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider
                            ${existingRecord?.status === 'present' ? 'bg-green-100 text-green-700' :
                              existingRecord?.status === 'absent' ? 'bg-destructive/10 text-destructive' :
                              existingRecord?.status === 'late' ? 'bg-yellow-100 text-yellow-700' :
                              'bg-slate-100 text-slate-700'}`}>
                            {statusLabel[existingRecord?.status || ''] || existingRecord?.status}
                          </div>
                        )}

                        {/* Edit mode: show inline selector per student */}
                        {isAttendanceMarked && isEditMode && (
                          <>
                            {isThisStudentEditing ? (
                              <div className="flex items-center gap-1">
                                <div className="flex rounded-md border overflow-hidden p-0.5 bg-muted">
                                  {statusButtons.map(({ key, label, activeClass }) => (
                                    <button
                                      key={key}
                                      disabled={isBeingUpdated}
                                      onClick={() => existingRecord && handleUpdateStatus(existingRecord.id, student.id, key)}
                                      className={`px-2.5 py-1.5 text-xs font-medium rounded-sm transition-colors ${existingRecord?.status === key ? `bg-white shadow-sm ${activeClass}` : 'text-muted-foreground hover:bg-black/5'}`}
                                    >
                                      {isBeingUpdated ? <Loader2 className="h-3 w-3 animate-spin" /> : label}
                                    </button>
                                  ))}
                                </div>
                                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setEditingStudentId(null)}>✕</Button>
                              </div>
                            ) : (
                              <button
                                onClick={() => setEditingStudentId(student.id)}
                                className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider cursor-pointer hover:opacity-80 transition-opacity
                                  ${existingRecord?.status === 'present' ? 'bg-green-100 text-green-700' :
                                    existingRecord?.status === 'absent' ? 'bg-destructive/10 text-destructive' :
                                    existingRecord?.status === 'late' ? 'bg-yellow-100 text-yellow-700' :
                                    'bg-slate-100 text-slate-700'}`}
                                title="O'zgartirish uchun bosing"
                              >
                                {statusLabel[existingRecord?.status || ''] || existingRecord?.status}
                              </button>
                            )}
                          </>
                        )}

                        {/* Not yet marked: show selector */}
                        {!isAttendanceMarked && (
                          <div className="flex rounded-md border overflow-hidden p-0.5 bg-muted">
                            {statusButtons.map(({ key, label, activeClass }) => (
                              <button
                                key={key}
                                onClick={() => handleStatusChange(student.id, key)}
                                className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors ${currentStatus === key ? `bg-white shadow-sm ${activeClass}` : 'text-muted-foreground hover:bg-black/5'}`}
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {isEditMode && (
              <p className="text-xs text-muted-foreground mt-3 text-center">
                O'quvchi statusini o'zgartirish uchun uning ustiga bosing
              </p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
