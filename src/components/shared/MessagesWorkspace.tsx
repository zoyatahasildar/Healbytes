"use client";

import * as React from "react";
import {
  CheckCheck,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Wifi,
  WifiOff,
} from "lucide-react";
import { env } from "@/lib/env";
import { usePortalNotifications, useToast } from "@/context";
import { formatDateTime } from "@/lib/formatters";
import {
  buildChatWebSocketUrl,
  mapBackendChatMessage,
  messagesService,
  type PlatformChatMessage,
  type PlatformConversation,
  type PlatformMessageContact,
} from "@/services/messages/messages.service";
import { Alert, Avatar, Badge, Button, Card, Input } from "@/components/ui";
import { PageHeader } from "@/components/layout";

export interface MessagesWorkspaceProps {
  token: string | null;
  currentUserId: number | null;
  portalLabel: "Doctor" | "Patient";
}

export function MessagesWorkspace({
  token,
  currentUserId,
  portalLabel,
}: MessagesWorkspaceProps) {
  const notifCtx = usePortalNotifications();
  const { showToast } = useToast();
  const refreshNotifsRef = React.useRef(notifCtx?.refreshNotifications);
  React.useEffect(() => {
    refreshNotifsRef.current = notifCtx?.refreshNotifications;
  }, [notifCtx?.refreshNotifications]);
  const [conversations, setConversations] = React.useState<
    PlatformConversation[]
  >([]);
  const [contacts, setContacts] = React.useState<PlatformMessageContact[]>([]);
  const [selectedConvId, setSelectedConvId] = React.useState<string | null>(
    null
  );
  const [messages, setMessages] = React.useState<PlatformChatMessage[]>([]);
  const [draftMessage, setDraftMessage] = React.useState("");
  const [showContacts, setShowContacts] = React.useState(false);

  const [isLoadingConvs, setIsLoadingConvs] = React.useState(true);
  const [isLoadingMsgs, setIsLoadingMsgs] = React.useState(false);
  const [isSending, setIsSending] = React.useState(false);
  const [wsConnected, setWsConnected] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const wsRef = React.useRef<WebSocket | null>(null);
  const bottomRef = React.useRef<HTMLDivElement | null>(null);
  const contactsRef = React.useRef(contacts);
  const currentUserIdRef = React.useRef(currentUserId);

  React.useEffect(() => {
    contactsRef.current = contacts;
  }, [contacts]);

  React.useEffect(() => {
    currentUserIdRef.current = currentUserId;
  }, [currentUserId]);

  const loadThreads = React.useCallback(async () => {
    setIsLoadingConvs(true);
    setError(null);
    try {
      const [convRes, contactRes] = await Promise.all([
        messagesService.listConversations(token),
        messagesService.listContacts(token),
      ]);
      setConversations(convRes.data);
      setContacts(contactRes.data);
      setSelectedConvId((prev) => {
        if (prev) return prev;
        if (convRes.data.length > 0) return convRes.data[0].conversationId;
        if (contactRes.data.length > 0) return contactRes.data[0].conversationId;
        return null;
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load clinical conversations right now."
      );
    } finally {
      setIsLoadingConvs(false);
    }
  }, [token]);

  React.useEffect(() => {
    let active = true;
    async function hydrate() {
      try {
        const [convRes, contactRes] = await Promise.all([
          messagesService.listConversations(token),
          messagesService.listContacts(token),
        ]);
        if (!active) return;
        setConversations(convRes.data);
        setContacts(contactRes.data);
        setSelectedConvId((prev) => {
          if (prev) return prev;
          if (convRes.data.length > 0) return convRes.data[0].conversationId;
          if (contactRes.data.length > 0) {
            return contactRes.data[0].conversationId;
          }
          return null;
        });
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load clinical conversations right now."
        );
      } finally {
        if (active) setIsLoadingConvs(false);
      }
    }
    void hydrate();
    return () => {
      active = false;
    };
  }, [token]);

  const activeThread = React.useMemo(() => {
    if (!selectedConvId) return null;
    const conv = conversations.find((c) => c.conversationId === selectedConvId);
    if (conv) return conv;
    const contact = contacts.find((c) => c.conversationId === selectedConvId);
    if (!contact) return null;
    return {
      conversationId: contact.conversationId,
      otherUserId: contact.otherUserId,
      otherUserName: contact.otherUserName,
      otherUserRole: contact.otherUserRole,
      appointmentId: contact.appointmentId,
      lastMessage: null,
      lastMessageAt: null,
      unreadCount: 0,
    } satisfies PlatformConversation;
  }, [contacts, conversations, selectedConvId]);

  React.useEffect(() => {
    if (!selectedConvId) {
      return;
    }
    let active = true;
    const convId = selectedConvId;
    async function hydrateMessages() {
      try {
        const res = await messagesService.getConversationMessages(convId, token);
        if (!active) return;
        setMessages(res.data);
        await messagesService.markConversationRead(convId, token);
        void refreshNotifsRef.current?.();
        if (!active) return;
        setConversations((prev) =>
          prev.map((c) =>
            c.conversationId === convId ? { ...c, unreadCount: 0 } : c
          )
        );
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load message history."
        );
      } finally {
        if (active) setIsLoadingMsgs(false);
      }
    }
    void hydrateMessages();
    return () => {
      active = false;
    };
  }, [selectedConvId, token]);

  // Live WebSocket connection when in real backend mode
  React.useEffect(() => {
    if (env.useMockAuth || !selectedConvId || !token) {
      return;
    }

    let closedIntentionally = false;
    let socket: WebSocket | null = null;
    try {
      socket = new WebSocket(buildChatWebSocketUrl(selectedConvId, token));
      wsRef.current = socket;

      socket.onopen = () => {
        if (!closedIntentionally) setWsConnected(true);
      };
      socket.onclose = () => {
        setWsConnected(false);
      };
      socket.onerror = () => {
        setWsConnected(false);
      };
      socket.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data);
          if (parsed && typeof parsed.error === "string") {
            setError(parsed.error);
            return;
          }
          const mapped = mapBackendChatMessage(parsed);
          setMessages((prev) =>
            prev.some((m) => m.id === mapped.id) ? prev : [...prev, mapped]
          );
          setConversations((prev) => {
            const exists = prev.some(
              (c) => c.conversationId === mapped.conversationId
            );
            if (exists) {
              return prev.map((c) =>
                c.conversationId === mapped.conversationId
                  ? {
                      ...c,
                      lastMessage: mapped.content,
                      lastMessageAt: mapped.createdAt,
                      unreadCount: 0,
                    }
                  : c
              );
            }
            const contactMatch = contactsRef.current.find(
              (c) => c.conversationId === mapped.conversationId
            );
            if (!contactMatch) return prev;
            return [
              {
                conversationId: contactMatch.conversationId,
                otherUserId: contactMatch.otherUserId,
                otherUserName: contactMatch.otherUserName,
                otherUserRole: contactMatch.otherUserRole,
                appointmentId: contactMatch.appointmentId,
                lastMessage: mapped.content,
                lastMessageAt: mapped.createdAt,
                unreadCount: 0,
              },
              ...prev,
            ];
          });
          if (
            currentUserIdRef.current !== null &&
            mapped.senderId !== currentUserIdRef.current &&
            mapped.conversationId === selectedConvId
          ) {
            void messagesService
              .markConversationRead(mapped.conversationId, token)
              .then(() => refreshNotifsRef.current?.())
              .catch(() => undefined);
          }
        } catch {
          // ignore malformed event payload
        }
      };
    } catch {
      // socket stays disconnected
    }

    return () => {
      closedIntentionally = true;
      wsRef.current = null;
      setWsConnected(false);
      if (socket && socket.readyState <= WebSocket.OPEN) {
        socket.close();
      }
    };
  }, [selectedConvId, token]);

  const displayedMessages = React.useMemo(
    () => (selectedConvId ? messages : []),
    [messages, selectedConvId]
  );

  const selectConversation = (convId: string) => {
    if (convId !== selectedConvId) {
      setIsLoadingMsgs(true);
      setMessages([]);
      setSelectedConvId(convId);
    }
  };

  React.useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleSendMessage = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeThread || !draftMessage.trim() || isSending) return;
    const text = draftMessage.trim();
    setError(null);

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      const clientMessageId =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `ws_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      wsRef.current.send(
        JSON.stringify({
          content: text,
          message_type: "TEXT",
          appointment_id: activeThread.appointmentId,
          client_message_id: clientMessageId,
        })
      );
      setDraftMessage("");
      return;
    }

    setIsSending(true);
    try {
      const res = await messagesService.sendMessage(
        {
          receiverId: activeThread.otherUserId,
          content: text,
          conversationId: activeThread.conversationId,
          appointmentId: activeThread.appointmentId ?? undefined,
        },
        token
      );
      setMessages((prev) =>
        prev.some((m) => m.id === res.data.id) ? prev : [...prev, res.data]
      );
      setConversations((prev) => {
        const exists = prev.some(
          (c) => c.conversationId === activeThread.conversationId
        );
        if (exists) {
          return prev.map((c) =>
            c.conversationId === activeThread.conversationId
              ? {
                  ...c,
                  lastMessage: res.data.content,
                  lastMessageAt: res.data.createdAt,
                }
              : c
          );
        }
        return [
          {
            ...activeThread,
            lastMessage: res.data.content,
            lastMessageAt: res.data.createdAt,
          },
          ...prev,
        ];
      });
      setDraftMessage("");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Unable to send message right now.";
      setError(msg);
      showToast({
        variant: "error",
        title: "Message Failed",
        message: msg,
      });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Messages"
        description={
          portalLabel === "Doctor"
            ? "Communicate securely with patients in your care."
            : "Message your HealBytes doctors directly about appointments and follow-up care."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {!env.useMockAuth && selectedConvId && (
              <Badge variant={wsConnected ? "teal" : "neutral"} dot>
                {wsConnected ? (
                  <span className="inline-flex items-center gap-1">
                    <Wifi className="h-3 w-3" /> Live
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <WifiOff className="h-3 w-3" /> REST Sync
                  </span>
                )}
              </Badge>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowContacts((v) => !v)}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              {showContacts ? "Hide Contacts" : "New Message"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadThreads()}
              leftIcon={<RefreshCw className="h-4 w-4" />}
            >
              Refresh
            </Button>
          </div>
        }
      />

      {error && (
        <Alert variant="error" title="Messaging error">
          {error}
        </Alert>
      )}

      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-4" padding="none">
          <div className="border-b border-slate-100 px-4 py-3.5">
            <h3 className="text-sm font-semibold text-slate-900">
              {showContacts ? "Eligible Care Contacts" : "Conversations"}
            </h3>
            <p className="text-xs text-slate-500">
              {showContacts
                ? "Contacts from your shared appointments"
                : `${conversations.length} active thread(s)`}
            </p>
          </div>

          <div className="max-h-[540px] divide-y divide-slate-100 overflow-y-auto">
            {isLoadingConvs ? (
              <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
                Loading threads...
              </div>
            ) : showContacts ? (
              contacts.length === 0 ? (
                <div className="px-4 py-10 text-center text-xs text-slate-500">
                  No appointment contacts available yet. Book or approve an
                  appointment to unlock direct messaging.
                </div>
              ) : (
                contacts.map((c) => (
                  <button
                    key={c.conversationId}
                    type="button"
                    onClick={() => {
                      selectConversation(c.conversationId);
                      setShowContacts(false);
                    }}
                    className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                      selectedConvId === c.conversationId ? "bg-sky-50/70" : ""
                    }`}
                  >
                    <Avatar name={c.otherUserName} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {c.otherUserName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {c.otherUserRole === "DOCTOR" ? "Doctor" : "Patient"}
                      </p>
                    </div>
                  </button>
                ))
              )
            ) : conversations.length === 0 && contacts.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-slate-500">
                No conversations yet.
              </div>
            ) : (
              (conversations.length > 0 ? conversations : contacts.map((c) => ({
                conversationId: c.conversationId,
                otherUserId: c.otherUserId,
                otherUserName: c.otherUserName,
                otherUserRole: c.otherUserRole,
                appointmentId: c.appointmentId,
                lastMessage: "Start a conversation",
                lastMessageAt: null,
                unreadCount: 0,
              }))).map((conv) => (
                <button
                  key={conv.conversationId}
                  type="button"
                  onClick={() => selectConversation(conv.conversationId)}
                  className={`flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 ${
                    selectedConvId === conv.conversationId ? "bg-sky-50/70" : ""
                  }`}
                >
                  <Avatar name={conv.otherUserName} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {conv.otherUserName}
                      </p>
                      {conv.unreadCount > 0 && (
                        <Badge variant="primary">{conv.unreadCount}</Badge>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {conv.lastMessage || "No messages yet"}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        </Card>

        <Card className="flex min-h-[540px] flex-col lg:col-span-8" padding="none">
          {!activeThread ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <MessageSquare className="h-8 w-8 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-slate-800">
                Select a conversation
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-500">
                Choose an existing thread on the left or click &ldquo;New
                Message&rdquo; to contact a doctor or patient you have an
                appointment with.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
                <div className="flex items-center gap-3">
                  <Avatar name={activeThread.otherUserName} size="sm" />
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      {activeThread.otherUserName}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {activeThread.otherUserRole === "DOCTOR"
                        ? "Healthcare Practitioner"
                        : "Patient"}
                    </p>
                  </div>
                </div>
                {activeThread.appointmentId && (
                  <Badge variant="neutral">
                    Appointment #{activeThread.appointmentId}
                  </Badge>
                )}
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/50 p-5">
                {isLoadingMsgs ? (
                  <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
                    Loading messages...
                  </div>
                ) : displayedMessages.length === 0 ? (
                  <p className="py-12 text-center text-xs text-slate-500">
                    No messages yet in this thread. Send a message below to
                    begin.
                  </p>
                ) : (
                  displayedMessages.map((msg) => {
                    const isMine =
                      currentUserId !== null
                        ? msg.senderId === currentUserId
                        : msg.senderId !== activeThread.otherUserId;

                    return (
                      <div
                        key={msg.id}
                        className={`flex ${isMine ? "justify-end" : "justify-start"}`}
                      >
                        <div
                          className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm shadow-xs ${
                            isMine
                              ? "bg-sky-600 text-white"
                              : "border border-slate-200 bg-white text-slate-800"
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words">
                            {msg.content}
                          </p>
                          <div
                            className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] ${
                              isMine ? "text-sky-100" : "text-slate-400"
                            }`}
                          >
                            <span>{formatDateTime(msg.createdAt)}</span>
                            {isMine && msg.readAt && (
                              <CheckCheck className="h-3 w-3" />
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              <form
                onSubmit={(e) => void handleSendMessage(e)}
                className="flex items-center gap-2 border-t border-slate-100 bg-white p-3.5"
              >
                <div className="flex-1">
                  <Input
                    value={draftMessage}
                    onChange={(e) => setDraftMessage(e.target.value)}
                    placeholder={`Message ${activeThread.otherUserName}...`}
                    aria-label="Message content"
                    disabled={isSending}
                  />
                </div>
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={isSending}
                  disabled={!draftMessage.trim()}
                  leftIcon={<Send className="h-4 w-4" />}
                >
                  Send
                </Button>
              </form>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
