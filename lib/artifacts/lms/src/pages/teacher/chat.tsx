import { useRef, useEffect, useState } from "react";
import { useGetMessages, useSendMessage, useListGroups, useListStudents } from "@workspace/api-client-react";
import { useAuth } from "@/components/auth-provider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MessageSquare, Send, User } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export default function TeacherChatPage() {
  const { user } = useAuth();
  const [selectedStudentUserId, setSelectedStudentUserId] = useState<number | null>(null);
  const [text, setText] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  // Fetch only groups owned by the current teacher (profileId = teacher record id)
  const { data: groupsData } = useListGroups(
    user?.profileId ? { teacherId: user.profileId } : undefined,
  );

  // Collect the current teacher's group IDs
  const myGroupIds = (groupsData ?? []).map((g: any) => g.id);

  // Fetch all students; filter to only those in the teacher's groups
  const { data: studentsData } = useListStudents();
  const myStudents = (studentsData ?? []).filter(
    (s: any) => s.groupId != null && myGroupIds.includes(s.groupId),
  );

  const { data: messagesData, isLoading: messagesLoading } = useGetMessages(
    selectedStudentUserId ? { partnerId: selectedStudentUserId } : undefined,
  );
  const sendMessage = useSendMessage();

  const messages = messagesData?.messages ?? [];

  const selectedStudent = myStudents.find(
    (s: any) => s.userId === selectedStudentUserId,
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = () => {
    if (!text.trim() || !selectedStudentUserId) return;
    sendMessage.mutate({ content: text.trim(), toUserId: selectedStudentUserId });
    setText("");
  };

  return (
    <div className="space-y-6 h-full flex flex-col">
      <div>
        <h1 className="text-3xl font-serif font-bold tracking-tight">O'quvchilar bilan chat</h1>
        <p className="text-muted-foreground mt-1">O'quvchilarga xabar yuboring.</p>
      </div>

      {/* Student selector — scoped to the teacher's own groups */}
      <div className="flex items-center gap-3">
        <Select
          value={selectedStudentUserId?.toString() ?? ""}
          onValueChange={(v) => setSelectedStudentUserId(Number(v))}
        >
          <SelectTrigger className="w-full sm:w-72">
            <SelectValue placeholder="O'quvchini tanlang..." />
          </SelectTrigger>
          <SelectContent>
            {myStudents.length === 0 ? (
              <SelectItem value="_empty" disabled>
                O'quvchilar topilmadi
              </SelectItem>
            ) : (
              myStudents.map((s: any) => (
                <SelectItem key={s.userId} value={s.userId.toString()}>
                  {s.firstName} {s.lastName}
                </SelectItem>
              ))
            )}
          </SelectContent>
        </Select>
      </div>

      <Card className="flex flex-col flex-1 min-h-0" style={{ minHeight: "520px" }}>
        <CardHeader className="border-b pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center">
              <User className="h-5 w-5 text-primary" />
            </div>
            <div>
              {selectedStudent ? (
                <>
                  <p className="font-semibold">
                    {selectedStudent.firstName} {selectedStudent.lastName}
                  </p>
                  <p className="text-xs text-muted-foreground font-normal">O'quvchi</p>
                </>
              ) : (
                <p className="font-semibold text-muted-foreground">O'quvchi tanlanmagan</p>
              )}
            </div>
          </CardTitle>
        </CardHeader>

        <CardContent
          className="flex-1 overflow-y-auto p-4 space-y-3"
          style={{ maxHeight: "420px" }}
        >
          {!selectedStudentUserId ? (
            <div className="flex flex-col items-center gap-3 py-12 text-muted-foreground">
              <MessageSquare className="h-12 w-12 opacity-30" />
              <p className="text-sm">Chat ochish uchun o'quvchini tanlang.</p>
            </div>
          ) : messagesLoading ? (
            <p className="text-center py-8 text-muted-foreground">Yuklanmoqda...</p>
          ) : messages.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-12 text-muted-foreground">
              <MessageSquare className="h-12 w-12 opacity-30" />
              <p className="text-sm">Birinchi xabarni yuboring!</p>
            </div>
          ) : (
            messages.map((msg: any) => {
              const isMine = msg.fromUserId === user?.id;
              return (
                <div key={msg.id} className={cn("flex", isMine ? "justify-end" : "justify-start")}>
                  <div
                    className={cn(
                      "max-w-[70%] rounded-2xl px-4 py-2.5 text-sm",
                      isMine
                        ? "bg-primary text-primary-foreground rounded-br-sm"
                        : "bg-muted rounded-bl-sm",
                    )}
                  >
                    <p>{msg.content}</p>
                    <p
                      className={cn(
                        "text-[10px] mt-1",
                        isMine ? "text-primary-foreground/60" : "text-muted-foreground",
                      )}
                    >
                      {format(new Date(msg.createdAt), "HH:mm")}
                    </p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </CardContent>

        <div className="border-t p-3 flex gap-2">
          <Input
            placeholder="Xabar yozing..."
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            disabled={!selectedStudentUserId || sendMessage.isPending}
          />
          <Button
            onClick={handleSend}
            disabled={!text.trim() || !selectedStudentUserId || sendMessage.isPending}
            size="icon"
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </Card>
    </div>
  );
}
