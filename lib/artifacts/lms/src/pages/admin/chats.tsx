import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { MessageSquare, Trash2, Settings, Users, Search, Video } from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";

function apiFetch(path: string, opts?: RequestInit) {
  return fetch(`/api${path}`, { credentials: "include", headers: { "Content-Type": "application/json" }, ...opts });
}

function useGroupChats() {
  return useQuery({
    queryKey: ["admin-group-chats"],
    queryFn: () => apiFetch("/group-chats").then((r) => r.json()),
  });
}

function useGroupChatDetail(chatId: number | null) {
  return useQuery<any>({
    queryKey: ["admin-group-chat-detail", chatId],
    queryFn: () => apiFetch(`/group-chats/${chatId}`).then((r) => r.json()),
    enabled: !!chatId,
    refetchInterval: 5000,
  });
}

const roleLabel: Record<string, string> = {
  admin: "Admin", teacher: "O'qituvchi", student: "O'quvchi", parent: "Ota-ona",
};

// ─── Chat Detail Dialog ────────────────────────────────────────────
function ChatDetailDialog({ chatId, onClose }: { chatId: number; onClose: () => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data, isLoading } = useGroupChatDetail(chatId);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [name, setName] = useState("");
  const [zoomUrl, setZoomUrl] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const openSettings = () => {
    setName(data?.name || "");
    setZoomUrl(data?.zoomUrl || "");
    setSettingsOpen(true);
  };

  const saveSettings = async () => {
    setSavingSettings(true);
    try {
      const r = await apiFetch(`/group-chats/${chatId}`, {
        method: "PATCH",
        body: JSON.stringify({ name: name.trim(), zoomUrl: zoomUrl.trim() || null }),
      });
      if (!r.ok) throw new Error();
      toast({ title: "✅ Sozlamalar saqlandi" });
      queryClient.invalidateQueries({ queryKey: ["admin-group-chat-detail", chatId] });
      queryClient.invalidateQueries({ queryKey: ["admin-group-chats"] });
      setSettingsOpen(false);
    } catch {
      toast({ title: "Xatolik", variant: "destructive" });
    }
    setSavingSettings(false);
  };

  const deleteMessage = async (msgId: number) => {
    if (!confirm("Bu xabarni o'chirasizmi?")) return;
    setDeletingId(msgId);
    try {
      const r = await apiFetch(`/group-chats/messages/${msgId}`, { method: "DELETE" });
      if (!r.ok) throw new Error();
      queryClient.invalidateQueries({ queryKey: ["admin-group-chat-detail", chatId] });
      toast({ title: "Xabar o'chirildi" });
    } catch {
      toast({ title: "Xabarni o'chirib bo'lmadi", variant: "destructive" });
    }
    setDeletingId(null);
  };

  return (
    <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col p-0 gap-0">
      <DialogHeader className="px-6 pt-6 pb-3 border-b">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <DialogTitle className="truncate">{isLoading ? "Yuklanmoqda..." : data?.name}</DialogTitle>
            {data?.members && (
              <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                <Users className="h-3 w-3" /> {data.members.length} a'zo
              </p>
            )}
          </div>
          <Button variant="outline" size="sm" onClick={openSettings} className="gap-1.5 shrink-0">
            <Settings className="h-3.5 w-3.5" /> Sozlamalar
          </Button>
        </div>
      </DialogHeader>

      <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4 bg-muted/20">
        {isLoading ? (
          <div className="py-8 text-center text-muted-foreground">Yuklanmoqda...</div>
        ) : !data?.messages?.length ? (
          <div className="py-8 text-center text-muted-foreground">Hozircha xabarlar yo'q.</div>
        ) : (
          data.messages.map((m: any) => (
            <div key={m.id} className="flex items-start gap-3 group">
              <Avatar className="h-8 w-8 shrink-0">
                <AvatarImage src={m.senderPhoto || undefined} />
                <AvatarFallback>{(m.senderName || "?").slice(0, 1)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-medium">{m.senderName}</span>
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0">{roleLabel[m.senderRole] || m.senderRole}</Badge>
                  <span className="text-[11px] text-muted-foreground">
                    {format(new Date(m.createdAt), "dd.MM.yyyy HH:mm")}
                  </span>
                </div>
                {m.content && <p className="text-sm mt-0.5 break-words whitespace-pre-wrap">{m.content}</p>}
                {m.mediaUrl && (
                  m.mediaType === "image" ? (
                    <img src={m.mediaUrl} alt="media" className="mt-1.5 max-h-48 rounded-lg border" />
                  ) : (
                    <a href={m.mediaUrl} target="_blank" rel="noreferrer" className="text-sm text-primary underline mt-1 inline-block">
                      📎 Media faylni ko'rish
                    </a>
                  )
                )}
              </div>
              <Button
                variant="ghost" size="icon"
                className="h-7 w-7 shrink-0 text-destructive opacity-0 group-hover:opacity-100 transition-opacity"
                disabled={deletingId === m.id}
                onClick={() => deleteMessage(m.id)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))
        )}
      </div>

      <DialogFooter className="px-6 py-3 border-t">
        <Button variant="outline" onClick={onClose}>Yopish</Button>
      </DialogFooter>

      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Chat sozlamalari</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Chat nomi</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} className="mt-1" />
            </div>
            <div>
              <Label>Zoom havolasi</Label>
              <Input value={zoomUrl} onChange={(e) => setZoomUrl(e.target.value)} placeholder="https://zoom.us/..." className="mt-1" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSettingsOpen(false)}>Bekor</Button>
            <Button onClick={saveSettings} disabled={savingSettings}>{savingSettings ? "Saqlanmoqda..." : "Saqlash"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DialogContent>
  );
}

// ─── Main Page ────────────────────────────────────────────────────
export default function AdminChatsPage() {
  const { data: chats, isLoading } = useGroupChats();
  const [search, setSearch] = useState("");
  const [openChatId, setOpenChatId] = useState<number | null>(null);

  const filtered = (chats || []).filter((c: any) =>
    !search.trim() ||
    c.name?.toLowerCase().includes(search.toLowerCase()) ||
    c.groupName?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-serif font-bold tracking-tight">Chatlar</h1>
        <p className="text-muted-foreground mt-1">Guruh chatlarini ko'ring va nazorat qiling.</p>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Guruh yoki chat nomi bo'yicha qidirish..." className="pl-9" />
      </div>

      {isLoading ? (
        <div className="py-8 text-center text-muted-foreground">Yuklanmoqda...</div>
      ) : !filtered.length ? (
        <div className="py-12 text-center border border-dashed rounded-lg text-muted-foreground">
          Chatlar topilmadi.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((c: any) => (
            <Card key={c.id} className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => setOpenChatId(c.id)}>
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="text-base leading-snug flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-primary shrink-0" />
                    <span className="truncate">{c.name}</span>
                  </CardTitle>
                  {c.zoomUrl && <Video className="h-4 w-4 text-muted-foreground shrink-0" />}
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                <Badge variant="secondary">{c.groupName}</Badge>
                <div className="flex items-center gap-1 text-sm text-muted-foreground">
                  <Users className="h-3.5 w-3.5" /> {c.memberCount} a'zo
                </div>
                {c.lastMessage ? (
                  <p className="text-xs text-muted-foreground truncate">{c.lastMessage}</p>
                ) : (
                  <p className="text-xs text-muted-foreground italic">Hali xabar yo'q</p>
                )}
                {c.lastMessageAt && (
                  <p className="text-[11px] text-muted-foreground">{format(new Date(c.lastMessageAt), "dd.MM.yyyy HH:mm")}</p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={!!openChatId} onOpenChange={(o) => { if (!o) setOpenChatId(null); }}>
        {openChatId && <ChatDetailDialog chatId={openChatId} onClose={() => setOpenChatId(null)} />}
      </Dialog>
    </div>
  );
}
