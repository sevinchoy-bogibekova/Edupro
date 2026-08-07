import { useRef, useEffect, useState } from "react";
import { useGetMessages, useSendMessage } from "@workspace/api-client-react";
import { useAuth } from "@/components/auth-provider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MessageSquare, Send, User } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

export default function StudentChatPage() {
  const { user } = useAuth();
  const { data, isLoading } = useGetMessages();
  const sendMessage = useSendMessage();
  const [text, setText] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  const messages   = data?.messages ?? [];
  const partnerName = data?.partnerName || "O'qituvchi";
  const partnerUserId = data?.partnerUserId;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = () => {
    if (!text.trim() || !partnerUserId) return;
    sendMessage.mutate({ content: text.trim(), toUserId: partnerUserId });
    setText("");
  };

  return (
    <div className="space-y-6 h-full flex flex-col">
      <div>
        <h1 className="text-3xl font-serif font-bold tracking-tight">O'qituvchi bilan chat</h1>
        <p className="text-muted-foreground mt-1">O'qituvchingizga xabar yuboring.</p>
      </div>

      <Card className="flex flex-col flex-1 min-h-0" style={{ minHeight: "520px" }}>
        <CardHeader className="border-b pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center">
              <User className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="font-semibold">{partnerName}</p>
              <p className="text-xs text-muted-foreground font-normal">O'qituvchi</p>
            </div>
          </CardTitle>
        </CardHeader>

        <CardContent className="flex-1 overflow-y-auto p-4 space-y-3" style={{ maxHeight: "420px" }}>
          {isLoading ? (
            <p className="text-center py-8 text-muted-foreground">Yuklanmoqda...</p>
          ) : !partnerUserId ? (
            <div className="flex flex-col items-center gap-3 py-12 text-muted-foreground">
              <MessageSquare className="h-12 w-12 opacity-30" />
              <p className="text-sm">O'qituvchi topilmadi. Guruhga biriktirilganingizdan so'ng chat ochiladi.</p>
            </div>
          ) : messages.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-12 text-muted-foreground">
              <MessageSquare className="h-12 w-12 opacity-30" />
              <p className="text-sm">O'qituvchiga birinchi xabarni yuboring!</p>
            </div>
          ) : (
            messages.map((msg) => {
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
                    <p className={cn("text-[10px] mt-1", isMine ? "text-primary-foreground/60" : "text-muted-foreground")}>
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
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
            disabled={!partnerUserId || sendMessage.isPending}
          />
          <Button onClick={handleSend} disabled={!text.trim() || !partnerUserId || sendMessage.isPending} size="icon">
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </Card>
    </div>
  );
}
