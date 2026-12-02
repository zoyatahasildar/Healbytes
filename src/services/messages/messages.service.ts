import { env } from "@/lib/env";
import { ApiClientError, apiClient } from "@/services/api/client";
import type { ApiResponse } from "@/types";

export interface PlatformConversation {
  conversationId: string;
  otherUserId: number;
  otherUserName: string;
  otherUserRole: string;
  appointmentId: number | null;
  lastMessage: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
}

export interface PlatformMessageContact {
  conversationId: string;
  otherUserId: number;
  otherUserName: string;
  otherUserRole: string;
  appointmentId: number | null;
}

export interface PlatformChatMessage {
  id: number;
  appointmentId: number | null;
  conversationId: string;
  senderId: number;
  receiverId: number;
  content: string;
  messageType: "TEXT" | "FILE";
  attachmentUrl: string | null;
  readAt: string | null;
  createdAt: string;
}

interface BackendConversationDto {
  conversation_id: string;
  other_user_id: number;
  other_user_name: string;
  other_user_role: string;
  appointment_id?: number | null;
  last_message?: string | null;
  last_message_at?: string | null;
  unread_count?: number;
}

interface BackendContactDto {
  conversation_id: string;
  other_user_id: number;
  other_user_name: string;
  other_user_role: string;
  appointment_id?: number | null;
}

interface BackendMessageDto {
  id: number;
  appointment_id?: number | null;
  conversation_id: string;
  sender_id: number;
  receiver_id: number;
  content: string;
  message_type: "TEXT" | "FILE";
  attachment_url?: string | null;
  read_at?: string | null;
  created_at: string;
}

function mapConversation(raw: BackendConversationDto): PlatformConversation {
  return {
    conversationId: raw.conversation_id,
    otherUserId: raw.other_user_id,
    otherUserName: raw.other_user_name,
    otherUserRole: raw.other_user_role,
    appointmentId: raw.appointment_id ?? null,
    lastMessage: raw.last_message ?? null,
    lastMessageAt: raw.last_message_at ?? null,
    unreadCount: raw.unread_count ?? 0,
  };
}

function mapContact(raw: BackendContactDto): PlatformMessageContact {
  return {
    conversationId: raw.conversation_id,
    otherUserId: raw.other_user_id,
    otherUserName: raw.other_user_name,
    otherUserRole: raw.other_user_role,
    appointmentId: raw.appointment_id ?? null,
  };
}

export function mapBackendChatMessage(
  raw: BackendMessageDto
): PlatformChatMessage {
  return {
    id: raw.id,
    appointmentId: raw.appointment_id ?? null,
    conversationId: raw.conversation_id,
    senderId: raw.sender_id,
    receiverId: raw.receiver_id,
    content: raw.content,
    messageType: raw.message_type,
    attachmentUrl: raw.attachment_url ?? null,
    readAt: raw.read_at ?? null,
    createdAt: raw.created_at,
  };
}

function requireToken(token?: string | null): string {
  if (!token) {
    throw new ApiClientError(
      {
        message: "Authentication credentials were not provided.",
        code: "UNAUTHORIZED",
        statusCode: 401,
      },
      401
    );
  }
  return token;
}

export function buildChatWebSocketUrl(
  conversationId: string,
  token: string
): string {
  const httpBase = env.apiBaseUrl.replace(/\/+$/, "");
  const wsBase = httpBase.replace(/^http:/i, "ws:").replace(/^https:/i, "wss:");
  return `${wsBase}/ws/chat/${encodeURIComponent(conversationId)}?token=${encodeURIComponent(token)}`;
}

const MOCK_CHAT_KEY = "healbytes_mock_chat_messages_v1";

function readMockMessages(): PlatformChatMessage[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(MOCK_CHAT_KEY);
    if (raw) return JSON.parse(raw) as PlatformChatMessage[];
  } catch {
    // ignore
  }
  const seeded: PlatformChatMessage[] = [
    {
      id: 1,
      appointmentId: 101,
      conversationId: "conv_1_2",
      senderId: 2,
      receiverId: 1,
      content: "Hello Doctor, I have uploaded my latest lipid profile ahead of our follow-up.",
      messageType: "TEXT",
      attachmentUrl: null,
      readAt: null,
      createdAt: new Date(Date.now() - 40 * 60_000).toISOString(),
    },
  ];
  try {
    window.localStorage.setItem(MOCK_CHAT_KEY, JSON.stringify(seeded));
  } catch {
    // ignore
  }
  return seeded;
}

function writeMockMessages(list: PlatformChatMessage[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MOCK_CHAT_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export const messagesService = {
  async listConversations(
    token?: string | null
  ): Promise<ApiResponse<PlatformConversation[]>> {
    if (env.useMockAuth) {
      const msgs = readMockMessages();
      const latest = msgs[msgs.length - 1];
      return {
        success: true,
        data: latest
          ? [
              {
                conversationId: "conv_1_2",
                otherUserId: 2,
                otherUserName: "Ananya Patel",
                otherUserRole: "PATIENT",
                appointmentId: 101,
                lastMessage: latest.content,
                lastMessageAt: latest.createdAt,
                unreadCount: msgs.filter((m) => !m.readAt).length,
              },
            ]
          : [],
      };
    }
    const activeToken = requireToken(token);
    const raw = await apiClient.get<BackendConversationDto[]>(
      "/messages/conversations",
      { token: activeToken }
    );
    return { success: true, data: (raw ?? []).map(mapConversation) };
  },

  async listContacts(
    token?: string | null
  ): Promise<ApiResponse<PlatformMessageContact[]>> {
    if (env.useMockAuth) {
      return {
        success: true,
        data: [
          {
            conversationId: "conv_1_2",
            otherUserId: 2,
            otherUserName: "Ananya Patel",
            otherUserRole: "PATIENT",
            appointmentId: 101,
          },
        ],
      };
    }
    const activeToken = requireToken(token);
    const raw = await apiClient.get<BackendContactDto[]>(
      "/messages/contacts",
      { token: activeToken }
    );
    return { success: true, data: (raw ?? []).map(mapContact) };
  },

  async getConversationMessages(
    conversationId: string,
    token?: string | null
  ): Promise<ApiResponse<PlatformChatMessage[]>> {
    if (env.useMockAuth) {
      return {
        success: true,
        data: readMockMessages().filter(
          (m) => m.conversationId === conversationId
        ),
      };
    }
    const activeToken = requireToken(token);
    const raw = await apiClient.get<BackendMessageDto[]>(
      `/messages/conversations/${encodeURIComponent(conversationId)}/messages`,
      { token: activeToken }
    );
    return { success: true, data: (raw ?? []).map(mapBackendChatMessage) };
  },

  async sendMessage(
    payload: {
      receiverId: number;
      content: string;
      conversationId?: string;
      appointmentId?: number;
      messageType?: "TEXT" | "FILE";
      attachmentUrl?: string;
    },
    token?: string | null
  ): Promise<ApiResponse<PlatformChatMessage>> {
    if (env.useMockAuth) {
      const existing = readMockMessages();
      const created: PlatformChatMessage = {
        id: existing.length + 1,
        appointmentId: payload.appointmentId ?? null,
        conversationId: payload.conversationId ?? `conv_1_${payload.receiverId}`,
        senderId: 1,
        receiverId: payload.receiverId,
        content: payload.content.trim(),
        messageType: payload.messageType ?? "TEXT",
        attachmentUrl: payload.attachmentUrl ?? null,
        readAt: null,
        createdAt: new Date().toISOString(),
      };
      writeMockMessages([...existing, created]);
      return { success: true, data: created };
    }
    const activeToken = requireToken(token);
    const raw = await apiClient.post<BackendMessageDto>(
      "/messages",
      {
        receiver_id: payload.receiverId,
        content: payload.content.trim(),
        conversation_id: payload.conversationId,
        appointment_id: payload.appointmentId,
        message_type: payload.messageType ?? "TEXT",
        attachment_url: payload.attachmentUrl,
        client_message_id:
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `msg_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
      },
      { token: activeToken }
    );
    return { success: true, data: mapBackendChatMessage(raw) };
  },

  async markConversationRead(
    conversationId: string,
    token?: string | null
  ): Promise<ApiResponse<null>> {
    if (env.useMockAuth) {
      const now = new Date().toISOString();
      writeMockMessages(
        readMockMessages().map((m) =>
          m.conversationId === conversationId && !m.readAt
            ? { ...m, readAt: now }
            : m
        )
      );
      return { success: true, data: null };
    }
    const activeToken = requireToken(token);
    await apiClient.patch(
      `/messages/conversations/${encodeURIComponent(conversationId)}/read`,
      undefined,
      { token: activeToken }
    );
    return { success: true, data: null };
  },
};
