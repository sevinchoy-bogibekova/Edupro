import { useState } from "react";
import {
  useListGroupChats,
  useGetGroupChat,
  useSendGroupMessage,
  useDeleteGroupMessage,
  getGetGroupChatQueryKey,
  getListGroupChatsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { MessagesSquare, Trash2, Send, Users } from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";

export default function AdminGroupChatsPage() {
  const { data: chats, isLoading } = useListGroupChats();
  const [openChatId, setOpenChatId] = useState<number | null>(null);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-serif font-bold tracking-tight">Guruh chatlari</h1>
        <p className="text-muted-foreground mt-1">
          Barcha guruh chatlarini shu yerdan kuzatishingiz, xabarlarni o'chirishingiz mumkin — to'liq nazorat.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MessagesSquare className="h-5 w-5 text-primary" /> Barcha chatlar
          </CardTitle>
          <CardDescription>Har bir guruhning shaxsiy chati avtomatik yaratiladi</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Guruh</TableHead>
                  <TableHead>Oxirgi xabar</TableHead>
                  <TableHead>A'zolar</TableHead>
                  <TableHead className="text-right">Amallar</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={4} className="text-center py-8">Yuklanmoqda...</TableCell></TableRow>
                ) : !chats?.length ? (
                  <TableRow><TableCell colSpan={4} className="text-center py-8 text-muted-foreground">Hali chatlar mavjud emas.</TableCell></TableRow>
                ) : chats.map((chat: any) => (
                  <TableRow key={chat.id} className="cursor-pointer" onClick={() => setOpenChatId(chat.id)}>
                    <TableCell className="font-medium">{chat.groupName || chat.name}</TableCell>
                    <TableCell className="text-sm text-muted-foreground max-w-xs truncate">
                      {chat.lastMessage || "—"}
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <Users className="h-3.5 w-3.5" /> {chat.memberCount}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); setOpenChatId(chat.id); }}>
                        Ko'rish
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <ChatDetailDialog chatId={openChatId} onClose={() => setOpenChatId(null)} />
    </div>
  );
}

function ChatDetailDialog({ chatId, onClose }: { chatId: number | null; onClose: () => void }) {
  const { data: chat, isLoading } = useGetGroupChat(chatId);
  const sendMessage = useSendGroupMessage();
  const deleteMessage = useDeleteGroupMessage();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [text, setText] = useState("");

  const handleSend = () => {
    if (!chatId || !text.trim()) return;
    sendMessage.mutate({ chatId, data: { content: text.trim() } }, {
      onSuccess: () => {
        setText("");
        queryClient.invalidateQueries({ queryKey: getGetGroupChatQueryKey(chatId) });
        queryClient.invalidateQueries({ queryKey: getListGroupChatsQueryKey() });
      },
      onError: (err: any) => {
        toast({ title: "Xatolik", description: err?.data?.error || "Xabar yuborilmadi", variant: "destructive" });
      },
    });
  };

  const handleDeleteMessage = (msgId: number) => {
    if (!chatId) return;
    if (!confirm("Bu xabarni o'chirishni tasdiqlaysizmi?")) return;
    deleteMessage.mutate({ msgId }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetGroupChatQueryKey(chatId) });
        toast({ title: "Xabar o'chirildi" });
      },
      onError: (err: any) => {
        toast({ title: "Xatolik", description: err?.data?.error || "Xabar o'chirilmadi", variant: "destructive" });
      },
    });
  };

  return (
    <Dialog open={!!chatId} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{chat?.name || "Chat"}</DialogTitle>
        </DialogHeader>

        {isLoading ? (
          <div className="text-center py-8 text-muted-foreground">Yuklanmoqda...</div>
        ) : (
          <>
            <div className="max-h-96 overflow-y-auto space-y-3 border rounded-md p-3">
              {!chat?.messages?.length ? (
                <div className="text-center text-sm text-muted-foreground py-6">Xabarlar yo'q.</div>
              ) : chat.messages.map((m: any) => (
                <div key={m.id} className="flex items-start gap-2 group">
                  <Avatar className="h-7 w-7 mt-0.5">
                    <AvatarFallback className="text-xs">{m.senderName?.[0] || "?"}</AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">{m.senderName}</span>
                      <span className="text-[10px] uppercase text-muted-foreground">{m.senderRole}</span>
                      <span className="text-[10px] text-muted-foreground">
                        {m.createdAt ? format(new Date(m.createdAt), "dd.MM.yyyy HH:mm") : ""}
                      </span>
                    </div>
                    {m.content && <div className="text-sm break-words">{m.content}</div>}
                    {m.mediaUrl && (
                      m.mediaType === "image"
                        ? <img src={m.mediaUrl} className="mt-1 max-h-40 rounded" />
                        : <a href={m.mediaUrl} target="_blank" rel="noreferrer" className="text-xs text-primary underline">📎 Media</a>
                    )}
                  </div>
                  <Button
                    variant="ghost" size="icon"
                    className="h-6 w-6 opacity-0 group-hover:opacity-100 text-destructive"
                    onClick={() => handleDeleteMessage(m.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>

            <div className="flex gap-2 pt-2">
              <Input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Xabar yozish (admin nomidan)..."
                onKeyDown={(e) => { if (e.key === "Enter") handleSend(); }}
              />
              <Button size="icon" onClick={handleSend} disabled={sendMessage.isPending || !text.trim()}>
                <Send className="h-4 w-4" />
              </Button>
            </div>

            {!!chat?.members?.length && (
              <div className="text-xs text-muted-foreground pt-1">
                A'zolar: {chat.members.map((m: any) => `${m.firstName} ${m.lastName}`).join(", ")}
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}