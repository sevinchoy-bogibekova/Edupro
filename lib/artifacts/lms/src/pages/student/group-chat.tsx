import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth-provider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  MessageSquare, Send, Users, Video, Image, X, ExternalLink,
} from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

function apiFetch(path: string, opts?: RequestInit) {
  return fetch(`/api${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
}

function useGroupChats() {
  return useQuery({
    queryKey: ["group-chats"],
    queryFn: () => apiFetch("/group-chats").then((r) => r.json()),
    refetchInterval: 10000,
  });
}

function useGroupChatMessages(chatId: number | null) {
  return useQuery({
    queryKey: ["group-chat-messages", chatId],
    queryFn: () => apiFetch(`/group-chats/${chatId}`).then((r) => r.json()),
    enabled: !!chatId,
    refetchInterval: 4000,
  });
}

function useSendGroupMessage(chatId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { content?: string; mediaUrl?: string; mediaType?: string }) =>
      apiFetch(`/group-chats/${chatId}/messages`, {
        method: "POST",
        body: JSON.stringify(body),
      }).then((r) => r.json()),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["group-chat-messages", chatId] });
      qc.invalidateQueries({ queryKey: ["group-chats"] });
    },
  });
}

function MediaMessage({ url, type }: { url: string; type: string | null }) {
  if (type === "image" || url.match(/\.(jpg|jpeg|png|gif|webp)(\?|$)/i)) {
    return (
      <div className="mt-1 max-w-xs rounded-lg overflow-hidden border">
        <img src={url} alt="media" className="w-full object-cover max-h-48" />
      </div>
    );
  }
  if (type === "video" || url.match(/\.(mp4|webm|mov)(\?|$)/i)) {
    return (
      <video controls className="mt-1 max-w-xs rounded-lg border max-h-48">
        <source src={url} />
      </video>
    );
  }
  return (
    <a href={url} target="_blank" rel="noopener noreferrer"
      className="mt-1 flex items-center gap-1 text-xs text-blue-500 hover:underline">
      <ExternalLink className="h-3 w-3" /> Media faylni ochish
    </a>
  );
}

function MembersList({ members }: { members: any[] }) {
  return (
    <div className="space-y-2">
      {members.map((m) => (
        <div key={m.id} className="flex items-center gap-2 text-sm">
          <Avatar className="h-7 w-7">
            <AvatarFallback className="text-xs">{m.firstName?.[0]}{m.lastName?.[0]}</AvatarFallback>
          </Avatar>
          <span className="flex-1 truncate">{m.firstName} {m.lastName}</span>
          <Badge variant="outline" className="text-[10px] shrink-0">
            {m.role === "teacher" ? "O'qituvchi" : m.role === "admin" ? "Admin" : "O'quvchi"}
          </Badge>
        </div>
      ))}
    </div>
  );
}

export default function StudentGroupChatPage() {
  const { user } = useAuth();
  const { data: chats, isLoading: chatsLoading } = useGroupChats();
  const [activeChatId, setActiveChatId] = useState<number | null>(null);
  const { data: chatData } = useGroupChatMessages(activeChatId);
  const [text, setText] = useState("");
  const [mediaUrl, setMediaUrl] = useState("");
  const [showMedia, setShowMedia] = useState(false);
  const [showMembers, setShowMembers] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const sendMsg = useSendGroupMessage(activeChatId ?? 0);

  // Auto-select first chat
  useEffect(() => {
    if (chats?.length && !activeChatId) {
      setActiveChatId(chats[0].id);
    }
  }, [chats, activeChatId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatData?.messages]);

  const handleSend = () => {
    if (!activeChatId) return;
    const hasText = text.trim();
    const hasMedia = mediaUrl.trim();
    if (!hasText && !hasMedia) return;

    const body: any = {};
    if (hasText) body.content = text.trim();
    if (hasMedia) {
      body.mediaUrl = mediaUrl.trim();
      body.mediaType = mediaUrl.match(/\.(mp4|webm|mov)/i) ? "video" : "image";
    }
    sendMsg.mutate(body, {
      onSuccess: () => {
        setText("");
        setMediaUrl("");
        setShowMedia(false);
      },
    });
  };

  const activeChat = chats?.find((c: any) => c.id === activeChatId);
  const messages = chatData?.messages ?? [];
  const members = chatData?.members ?? [];

  return (
    <div className="h-full flex flex-col space-y-4" style={{ minHeight: "80vh" }}>
      <div>
        <h1 className="text-3xl font-serif font-bold tracking-tight">Guruh chati</h1>
        <p className="text-muted-foreground mt-1">Guruhingiz bilan muloqot qiling.</p>
      </div>

      {chatsLoading ? (
        <div className="flex items-center justify-center py-24 text-muted-foreground">Yuklanmoqda...</div>
      ) : !chats?.length ? (
        <Card className="border-dashed">
          <CardContent className="p-12 text-center">
            <MessageSquare className="h-12 w-12 text-muted-foreground mx-auto mb-4 opacity-40" />
            <p className="text-muted-foreground">Hozircha guruh chatiz yo'q. Guruhga qo'shilganingizdan keyin chat ochiladi.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-4 flex-1 min-h-0 md:flex-row md:h-[calc(100dvh-220px)]">
          {/* Chat list (left) */}
          <div className="flex w-full shrink-0 gap-2 overflow-x-auto scrollbar-none pb-1 md:w-72 md:flex-col md:overflow-visible md:pb-0">
            {chats.map((chat: any) => (
              <button
                key={chat.id}
                onClick={() => setActiveChatId(chat.id)}
                className={cn(
                  "text-left rounded-xl border p-3 transition-colors hover:bg-muted/50 min-w-[10rem] md:min-w-0",
                  activeChatId === chat.id ? "border-primary bg-primary/5" : "border-border"
                )}
              >
                <div className="flex items-center gap-2 mb-1">
                  <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                    <MessageSquare className="h-4 w-4 text-primary" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-medium text-sm truncate">{chat.name}</p>
                    <p className="text-xs text-muted-foreground">{chat.memberCount} a'zo</p>
                  </div>
                </div>
                {chat.lastMessage && (
                  <p className="text-xs text-muted-foreground truncate pl-10">{chat.lastMessage}</p>
                )}
              </button>
            ))}
          </div>

          {/* Chat window (right) */}
          {activeChatId && (
            <Card className="flex-1 flex flex-col min-h-0 overflow-hidden h-[calc(100dvh-22rem)] md:h-auto">
              {/* Header */}
              <CardHeader className="border-b pb-3 pt-3 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-primary" />
                    {activeChat?.name}
                  </CardTitle>
                  <div className="flex items-center gap-2">
                    {activeChat?.zoomUrl && (
                      <a href={activeChat.zoomUrl} target="_blank" rel="noopener noreferrer">
                        <Button variant="outline" size="sm" className="gap-1 h-8 text-xs">
                          <Video className="h-3.5 w-3.5 text-blue-500" /> Zoom
                        </Button>
                      </a>
                    )}
                    <Button
                      variant="ghost" size="sm"
                      className={cn("h-8 gap-1 text-xs", showMembers && "bg-muted")}
                      onClick={() => setShowMembers((v) => !v)}
                    >
                      <Users className="h-3.5 w-3.5" /> {members.length}
                    </Button>
                  </div>
                </div>
              </CardHeader>

              <div className="flex flex-1 min-h-0 overflow-hidden">
                {/* Messages */}
                <div className="flex-1 flex flex-col min-h-0">
                  <ScrollArea className="flex-1 p-4">
                    <div className="space-y-3">
                      {messages.length === 0 ? (
                        <div className="flex flex-col items-center gap-3 py-12 text-muted-foreground">
                          <MessageSquare className="h-12 w-12 opacity-30" />
                          <p className="text-sm">Birinchi xabarni yuboring!</p>
                        </div>
                      ) : (
                        messages.map((msg: any) => {
                          const isMine = msg.fromUserId === user?.id;
                          return (
                            <div key={msg.id} className={cn("flex gap-2", isMine ? "justify-end" : "justify-start")}>
                              {!isMine && (
                                <Avatar className="h-7 w-7 shrink-0 mt-1">
                                  <AvatarFallback className="text-[10px]">
                                    {msg.senderName?.split(" ").map((n: string) => n[0]).join("").slice(0, 2)}
                                  </AvatarFallback>
                                </Avatar>
                              )}
                              <div className={cn("max-w-[65%]", isMine ? "items-end" : "items-start", "flex flex-col")}>
                                {!isMine && (
                                  <span className="text-[11px] text-muted-foreground mb-0.5 ml-1">
                                    {msg.senderName}
                                    {msg.senderRole === "teacher" && (
                                      <span className="ml-1 text-primary font-medium">· O'qituvchi</span>
                                    )}
                                  </span>
                                )}
                                <div className={cn(
                                  "rounded-2xl px-3 py-2 text-sm",
                                  isMine
                                    ? "bg-primary text-primary-foreground rounded-br-sm"
                                    : "bg-muted rounded-bl-sm"
                                )}>
                                  {msg.content && <p>{msg.content}</p>}
                                  {msg.mediaUrl && <MediaMessage url={msg.mediaUrl} type={msg.mediaType} />}
                                  <p className={cn("text-[10px] mt-1", isMine ? "text-primary-foreground/60" : "text-muted-foreground")}>
                                    {format(new Date(msg.createdAt), "HH:mm")}
                                  </p>
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                      <div ref={bottomRef} />
                    </div>
                  </ScrollArea>

                  {/* Input */}
                  <div className="border-t p-3 space-y-2 shrink-0">
                    {showMedia && (
                      <div className="flex gap-2 items-center">
                        <Input
                          placeholder="Rasm yoki video URL manzilini kiriting..."
                          value={mediaUrl}
                          onChange={(e) => setMediaUrl(e.target.value)}
                          className="h-8 text-sm"
                        />
                        <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => { setShowMedia(false); setMediaUrl(""); }}>
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                    <div className="flex gap-2">
                      <Button
                        variant="ghost" size="icon"
                        className={cn("h-9 w-9 shrink-0", showMedia && "text-primary")}
                        onClick={() => setShowMedia((v) => !v)}
                        title="Rasm/video yuborish"
                      >
                        <Image className="h-4 w-4" />
                      </Button>
                      <Input
                        placeholder="Xabar yozing..."
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
                        disabled={sendMsg.isPending}
                        className="h-9"
                      />
                      <Button
                        onClick={handleSend}
                        disabled={(!text.trim() && !mediaUrl.trim()) || sendMsg.isPending}
                        size="icon" className="h-9 w-9 shrink-0"
                      >
                        <Send className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>

                {/* Members panel */}
                {showMembers && (
                  <div className="w-56 border-l p-3 shrink-0">
                    <p className="text-xs font-semibold text-muted-foreground uppercase mb-3">A'zolar</p>
                    <MembersList members={members} />
                  </div>
                )}
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
