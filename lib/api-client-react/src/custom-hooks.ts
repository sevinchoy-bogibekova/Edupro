/**
 * Custom React Query hooks for endpoints not covered by codegen.
 */
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { customFetch } from "./custom-fetch";

// ── Types ──────────────────────────────────────────────────────────────────

export interface StudentContract {
  id: number;
  studentId: number;
  studentName: string;
  contractNumber: string;
  amount: number;
  signedAt: string | null;
  status: string;
  notes: string | null;
  createdAt: string;
}

export interface ChatMessage {
  id: number;
  fromUserId: number;
  toUserId: number;
  content: string;
  isRead: boolean;
  createdAt: string;
}

export interface ChatResponse {
  messages: ChatMessage[];
  partnerUserId: number | null;
  partnerName: string;
}

// ── Contracts ──────────────────────────────────────────────────────────────

export function useListContracts(params?: { studentId?: number }) {
  return useQuery({
    queryKey: ["contracts", params],
    queryFn: () => {
      const qs = params?.studentId ? `?studentId=${params.studentId}` : "";
      return customFetch<StudentContract[]>(`/api/contracts${qs}`);
    },
  });
}

// ── Group Leaderboard ──────────────────────────────────────────────────────

export interface GroupLeaderboardEntry {
  studentId: number;
  firstName: string;
  lastName: string;
  photoUrl: string | null;
  groupName: string | null;
  avgGrade: number;
  attendanceRate: number;
  score: number;
  rank: number;
}

export function useGroupLeaderboard() {
  return useQuery({
    queryKey: ["leaderboard-group"],
    queryFn: () => customFetch<GroupLeaderboardEntry[]>("/api/leaderboard/group"),
  });
}

// ── Messages / Chat ────────────────────────────────────────────────────────

export function useGetMessages(params?: { partnerId?: number }) {
  return useQuery({
    queryKey: ["messages", params],
    queryFn: () => {
      const qs = params?.partnerId ? `?partnerId=${params.partnerId}` : "";
      return customFetch<ChatResponse>(`/api/messages${qs}`);
    },
    refetchInterval: 5000, // poll every 5s for new messages
  });
}

export function useSendMessage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { content: string; toUserId: number }) =>
      customFetch<ChatMessage>("/api/messages", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["messages"] });
    },
  });
}

// ── Group Chats (admin — to'liq nazorat) ────────────────────────────────────

export interface GroupChatSummary {
  id: number;
  name: string;
  groupId: number;
  groupName: string;
  zoomUrl: string | null;
  memberCount: number;
  lastMessage: string | null;
  lastMessageAt: string | null;
}

export interface GroupChatMessage {
  id: number;
  fromUserId: number;
  senderName: string;
  senderPhoto: string | null;
  senderRole: string;
  content: string | null;
  mediaUrl: string | null;
  mediaType: string | null;
  createdAt: string;
}

export interface GroupChatMember {
  id: number;
  firstName: string;
  lastName: string;
  photoUrl: string | null;
  role: string;
  chatRole: string;
}

export interface GroupChatDetail {
  id: number;
  name: string;
  groupId: number;
  zoomUrl: string | null;
  messages: GroupChatMessage[];
  members: GroupChatMember[];
  currentUserId: number;
}

export function getListGroupChatsQueryKey() {
  return ["group-chats"] as const;
}

export function useListGroupChats() {
  return useQuery({
    queryKey: getListGroupChatsQueryKey(),
    queryFn: () => customFetch<GroupChatSummary[]>("/api/group-chats"),
  });
}

export function getGetGroupChatQueryKey(chatId: number) {
  return ["group-chats", chatId] as const;
}

export function useGetGroupChat(chatId: number | null) {
  return useQuery({
    queryKey: getGetGroupChatQueryKey(chatId ?? 0),
    queryFn: () => customFetch<GroupChatDetail>(`/api/group-chats/${chatId}`),
    enabled: chatId != null,
  });
}

export function useSendGroupMessage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      chatId,
      data,
    }: {
      chatId: number;
      data: { content?: string; mediaUrl?: string; mediaType?: string };
    }) =>
      customFetch<GroupChatMessage>(`/api/group-chats/${chatId}/messages`, {
        method: "POST",
        body: JSON.stringify(data),
      }),
    onSuccess: (_result, variables) => {
      qc.invalidateQueries({ queryKey: getGetGroupChatQueryKey(variables.chatId) });
      qc.invalidateQueries({ queryKey: getListGroupChatsQueryKey() });
    },
  });
}

export function useDeleteGroupMessage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ msgId }: { msgId: number }) =>
      customFetch<void>(`/api/group-chats/messages/${msgId}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: getListGroupChatsQueryKey() });
    },
  });
}