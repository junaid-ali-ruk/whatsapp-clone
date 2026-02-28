import {
  CheckCheck,
  CircleDashed,
  Loader2,
  LogOut,
  MessageSquare,
  MoreVertical,
  Plus,
  Search,
  Settings,
  Smile,
  Users,
  UsersRound,
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Form,
  redirect,
  useLoaderData,
  useNavigate,
  type ActionFunctionArgs,
} from "react-router";
import {
  AuthApiRequestError,
  fetchAuthProfile,
  logoutAccount,
  normalizeAuthApiError,
} from "../lib/auth/api";
import type { AuthenticatedUser } from "../lib/auth/types";
import {
  createGroupChat,
  fetchConversationMessages,
  fetchConversations,
  inviteGroupMember,
  sendConversationMessage,
  startDirectChat,
} from "../lib/chat/api";
import type { ChatConversation, ChatMessage } from "../lib/chat/types";

type DashboardLoaderData = {
  user: AuthenticatedUser;
};

export async function appLoader(): Promise<DashboardLoaderData | Response> {
  try {
    return await fetchAuthProfile();
  } catch (error) {
    if (error instanceof AuthApiRequestError && (error.status === 401 || error.status === 0)) {
      return redirect("/auth/login");
    }
    throw error;
  }
}

export async function appAction({ request }: ActionFunctionArgs): Promise<Response> {
  if (request.method.toUpperCase() !== "POST") {
    return redirect("/");
  }

  try {
    await logoutAccount();
  } catch (error) {
    if (!(error instanceof AuthApiRequestError && error.status === 401)) {
      throw error;
    }
  }

  return redirect("/auth/login");
}

function initials(firstName: string, lastName: string): string {
  const first = firstName.charAt(0).toUpperCase();
  const last = lastName.charAt(0).toUpperCase();
  return `${first}${last}`.trim() || "U";
}

function formatConversationTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatProfileDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleDateString([], {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function parseEmails(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[\s,;]+/)
        .map((value) => value.trim().toLowerCase())
        .filter((value) => value.length > 0),
    ),
  );
}

export function AppPlaceholderPage() {
  const { user } = useLoaderData<DashboardLoaderData>();
  const navigate = useNavigate();
  const profileInitial = initials(user.firstName, user.lastName);

  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messageInput, setMessageInput] = useState("");
  const [search, setSearch] = useState("");

  const [loadingConversations, setLoadingConversations] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);

  const [startModalOpen, setStartModalOpen] = useState(false);
  const [startEmail, setStartEmail] = useState("");
  const [groupName, setGroupName] = useState("");
  const [groupEmails, setGroupEmails] = useState("");
  const [startModalError, setStartModalError] = useState<string | null>(null);
  const [startModalBusy, setStartModalBusy] = useState(false);

  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteBusy, setInviteBusy] = useState(false);

  const messageListRef = useRef<HTMLDivElement | null>(null);

  const selectedConversation = useMemo(
    () => conversations.find((conversation) => conversation.id === selectedConversationId) ?? null,
    [conversations, selectedConversationId],
  );

  const selectedPeer = useMemo(() => {
    if (!selectedConversation || selectedConversation.type !== "direct") {
      return null;
    }

    return selectedConversation.participants.find((participant) => participant.id !== user.id) ?? null;
  }, [selectedConversation, user.id]);

  const canInvite =
    selectedConversation?.type === "group" &&
    selectedConversation.ownerId === user.id;

  const filteredConversations = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    if (!normalizedSearch) {
      return conversations;
    }

    return conversations.filter((conversation) => {
      const base = [conversation.name, conversation.lastMessage?.content ?? ""]
        .join(" ")
        .toLowerCase();
      const participantMatch = conversation.participants.some((participant) =>
        `${participant.firstName} ${participant.lastName} ${participant.email}`
          .toLowerCase()
          .includes(normalizedSearch),
      );

      return base.includes(normalizedSearch) || participantMatch;
    });
  }, [conversations, search]);

  useEffect(() => {
    const load = async () => {
      try {
        setLoadingConversations(true);
        const response = await fetchConversations();
        setConversations(response.conversations);
        setSelectedConversationId((previous) => {
          if (previous && response.conversations.some((conversation) => conversation.id === previous)) {
            return previous;
          }
          return response.conversations[0]?.id ?? null;
        });
      } catch (error) {
        setPageError(normalizeAuthApiError(error));
      } finally {
        setLoadingConversations(false);
      }
    };

    void load();
  }, []);

  useEffect(() => {
    if (!selectedConversationId) {
      setMessages([]);
      return;
    }

    const loadMessages = async () => {
      try {
        setLoadingMessages(true);
        const response = await fetchConversationMessages(selectedConversationId);
        setMessages(response.messages);
      } catch (error) {
        setPageError(normalizeAuthApiError(error));
      } finally {
        setLoadingMessages(false);
      }
    };

    void loadMessages();
  }, [selectedConversationId]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      void (async () => {
        try {
          const response = await fetchConversations();
          setConversations(response.conversations);
        } catch {
          // Keep current UI stable if polling fails.
        }

        if (!selectedConversationId) {
          return;
        }

        try {
          const response = await fetchConversationMessages(selectedConversationId);
          setMessages(response.messages);
        } catch {
          // Keep current UI stable if polling fails.
        }
      })();
    }, 5000);

    return () => window.clearInterval(interval);
  }, [selectedConversationId]);

  useEffect(() => {
    const element = messageListRef.current;
    if (!element) {
      return;
    }

    element.scrollTop = element.scrollHeight;
  }, [messages]);

  async function refreshConversations(selectConversationId?: string) {
    const response = await fetchConversations();
    setConversations(response.conversations);
    if (selectConversationId) {
      setSelectedConversationId(selectConversationId);
      return;
    }

    setSelectedConversationId((previous) => {
      if (previous && response.conversations.some((conversation) => conversation.id === previous)) {
        return previous;
      }
      return response.conversations[0]?.id ?? null;
    });
  }

  async function handleSendMessage() {
    if (!selectedConversationId) {
      return;
    }

    const content = messageInput.trim();
    if (!content) {
      return;
    }

    try {
      const response = await sendConversationMessage(selectedConversationId, content);
      setMessages((previous) => [...previous, response.message]);
      setMessageInput("");
      await refreshConversations(selectedConversationId);
    } catch (error) {
      setPageError(normalizeAuthApiError(error));
    }
  }

  return (
    <motion.div
      key="dashboard"
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.2 }}
      className="h-screen w-full overflow-hidden bg-[#f3f2f1] text-[#242424]"
    >
      <div className="relative flex h-full w-full overflow-hidden bg-white shadow-lg">
        <nav className="z-20 flex w-[60px] flex-col items-center justify-between border-r border-[#d1d7db] bg-[#f3f2f1] py-3">
          <div className="mt-2 flex flex-col items-center gap-6">
            <button className="relative text-[#242424]" type="button">
              <span className="absolute left-0 top-0 h-full w-[3px] rounded-r-sm bg-[#0078D4]" />
              <MessageSquare className="h-6 w-6" />
            </button>
            <button
              className="text-[#605e5c] transition-colors hover:text-[#242424]"
              type="button"
              onClick={() => navigate("/status")}
            >
              <CircleDashed className="h-6 w-6" />
            </button>
            <button className="text-[#605e5c] transition-colors hover:text-[#242424]" type="button">
              <Users className="h-6 w-6" />
            </button>
            <button className="text-[#605e5c] transition-colors hover:text-[#242424]" type="button">
              <UsersRound className="h-6 w-6" />
            </button>
          </div>
          <div className="mb-2 flex flex-col items-center gap-6">
            <button
              className="text-[#605e5c] transition-colors hover:text-[#242424]"
              type="button"
              onClick={() => navigate("/settings")}
            >
              <Settings className="h-6 w-6" />
            </button>
            <Form method="post">
              <button
                type="submit"
                className="text-[#605e5c] transition-colors hover:text-[#a4262c]"
                aria-label="Sign out"
              >
                <LogOut className="h-6 w-6" />
              </button>
            </Form>
            <button
              type="button"
              onClick={() => navigate(`/profile/${user.id}`)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[#deecf9] text-xs font-semibold text-[#005a9e]"
            >
              {profileInitial}
            </button>
          </div>
        </nav>

        <aside className="flex h-full min-w-[340px] w-[400px] flex-col border-r border-[#d1d7db] bg-white">
          <header className="flex h-[60px] shrink-0 items-center justify-between px-4 py-2">
            <div className="flex items-center gap-2">
              <OpenMessageLogo />
              <h1 className="text-2xl font-bold tracking-tight text-[#242424]">OpenMessage</h1>
            </div>
            <div className="flex gap-4 text-black">
              <button
                className="rounded-full p-2 transition-colors hover:bg-[#f3f2f1]"
                type="button"
                onClick={() => setStartModalOpen(true)}
                aria-label="Start new chat"
              >
                <Plus className="h-5 w-5" />
              </button>
              <button className="rounded-full p-2 transition-colors hover:bg-[#f3f2f1]" type="button">
                <MoreVertical className="h-5 w-5" />
              </button>
            </div>
          </header>

          <div className="shrink-0 px-3 py-2">
            <div className="flex h-9 items-center rounded-lg bg-[#f3f2f1] px-3">
              <Search className="mr-3 h-4 w-4 text-[#605e5c]" />
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.currentTarget.value)}
                placeholder="Search conversations"
                className="w-full border-none bg-transparent p-0 text-sm text-[#242424] placeholder:text-[#605e5c] focus:outline-none"
              />
            </div>
          </div>

          <div className="custom-scrollbar flex-1 overflow-x-hidden overflow-y-auto">
            {loadingConversations ? (
              <div className="flex h-full items-center justify-center text-sm text-[#605e5c]">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading chats...
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="px-4 py-8 text-sm text-[#605e5c]">No chats yet. Use + to start one.</div>
            ) : (
              filteredConversations.map((conversation) => {
                const active = conversation.id === selectedConversationId;
                const subtitle = conversation.lastMessage?.content || "No messages yet";
                const time = conversation.lastMessage?.createdAt ?? conversation.updatedAt;
                const peer =
                  conversation.type === "direct"
                    ? conversation.participants.find((participant) => participant.id !== user.id)
                    : null;

                const initial = peer
                  ? initials(peer.firstName, peer.lastName)
                  : conversation.type === "group"
                    ? "GR"
                    : "DM";

                return (
                  <button
                    key={conversation.id}
                    type="button"
                    onClick={() => setSelectedConversationId(conversation.id)}
                    className={`flex w-full items-center px-3 py-3 text-left transition-colors ${
                      active ? "bg-[#edf4fc]" : "hover:bg-[#f9f8f7]"
                    }`}
                  >
                    <div className="mr-3 flex h-[49px] w-[49px] shrink-0 items-center justify-center rounded-full bg-[#deecf9] text-sm font-semibold text-[#005a9e]">
                      {initial}
                    </div>
                    <div className="min-w-0 flex-1 border-b border-[#f0f2f5] pb-3">
                      <div className="mb-0.5 flex items-baseline justify-between gap-2">
                        <span className="truncate text-[16px] font-medium text-[#242424]">{conversation.name}</span>
                        <span className="shrink-0 text-[12px] text-[#605e5c]">
                          {formatConversationTime(time)}
                        </span>
                      </div>
                      <div className="flex items-center text-[13px] text-[#605e5c]">
                        {conversation.lastMessage?.senderId === user.id ? (
                          <CheckCheck className="mr-1 h-3.5 w-3.5 text-[#0078D4]" />
                        ) : null}
                        <span className="truncate">{subtitle}</span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        <main className="relative flex h-full flex-1 flex-col bg-[#f3f2f1]">
          {selectedConversation ? (
            <>
              <header className="relative z-10 flex h-[60px] shrink-0 items-center justify-between border-l border-[#d1d7db] bg-[#f3f2f1] px-4 py-2">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedPeer) {
                        navigate(`/profile/${selectedPeer.id}`);
                      }
                    }}
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-[#deecf9] text-sm font-semibold text-[#005a9e]"
                  >
                    {selectedPeer
                      ? initials(selectedPeer.firstName, selectedPeer.lastName)
                      : "GR"}
                  </button>
                  <div className="min-w-0">
                    <p className="truncate text-[16px] font-medium text-[#242424]">{selectedConversation.name}</p>
                    <p className="truncate text-[12px] text-[#605e5c]">
                      {selectedConversation.type === "group"
                        ? `${selectedConversation.participants.length} participants`
                        : selectedPeer?.email || "Direct message"}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 text-[#605e5c]">
                  {canInvite ? (
                    <button
                      type="button"
                      onClick={() => setInviteModalOpen(true)}
                      className="rounded-full border border-[#d1d1d1] px-3 py-1 text-sm font-medium text-[#005a9e] transition-colors hover:bg-[#deecf9]"
                    >
                      Invite
                    </button>
                  ) : null}
                  <button type="button">
                    <Search className="h-5 w-5" />
                  </button>
                  <button type="button">
                    <MoreVertical className="h-5 w-5" />
                  </button>
                </div>
              </header>

              <div
                ref={messageListRef}
                className="custom-scrollbar relative z-10 flex flex-1 flex-col overflow-y-auto px-[9%] py-4"
              >
                {loadingMessages ? (
                  <div className="flex h-full items-center justify-center text-sm text-[#605e5c]">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading messages...
                  </div>
                ) : messages.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-sm text-[#605e5c]">
                    No messages yet. Say hi.
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {messages.map((message) => {
                      const mine = message.sender.id === user.id;

                      return (
                        <div key={message.id} className={mine ? "flex justify-end" : "flex justify-start"}>
                          <div
                            className={mine
                              ? "max-w-[70%] rounded-lg rounded-tr-none bg-[#deecf9] px-3 py-2 shadow-sm"
                              : "max-w-[70%] rounded-lg rounded-tl-none bg-white px-3 py-2 shadow-sm"}
                          >
                            {!mine && selectedConversation.type === "group" ? (
                              <p className="mb-1 text-[11px] font-semibold text-[#005a9e]">
                                {message.sender.firstName} {message.sender.lastName}
                              </p>
                            ) : null}
                            <p className="text-[14px] leading-5 text-[#242424]">{message.content}</p>
                            <p className="mt-1 text-right text-[11px] text-[#605e5c]">
                              {formatConversationTime(message.createdAt)}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <footer className="relative z-10 flex shrink-0 items-center gap-2 bg-[#f3f2f1] px-4 py-2">
                <div className="flex w-full items-center gap-3">
                  <button
                    className="rounded-full p-2 text-[#605e5c] transition-colors hover:bg-[#edebe9]"
                    type="button"
                    onClick={() => setStartModalOpen(true)}
                  >
                    <Plus className="h-6 w-6" />
                  </button>
                  <div className="flex flex-1 items-center rounded-lg bg-white px-3 py-2 shadow-sm">
                    <button
                      className="mr-3 text-[#605e5c] transition-colors hover:text-[#242424]"
                      type="button"
                    >
                      <Smile className="h-6 w-6" />
                    </button>
                    <input
                      type="text"
                      value={messageInput}
                      onChange={(event) => setMessageInput(event.currentTarget.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          void handleSendMessage();
                        }
                      }}
                      placeholder="Type a message"
                      className="flex-1 border-none bg-transparent p-0 text-[15px] text-[#242424] placeholder:text-[#605e5c] focus:outline-none"
                    />
                  </div>
                  <button
                    className="rounded-full bg-[#0078D4] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#005a9e]"
                    type="button"
                    onClick={() => void handleSendMessage()}
                  >
                    Send
                  </button>
                </div>
              </footer>
            </>
          ) : (
            <div className="flex h-full items-center justify-center text-[#605e5c]">
              Select a chat from the sidebar or create one with +.
            </div>
          )}
        </main>
      </div>

      {startModalOpen ? (
        <Modal onClose={() => setStartModalOpen(false)} title="Start Chat or Create Group">
          {startModalError ? <p className="mb-3 text-sm text-[#a4262c]">{startModalError}</p> : null}

          <div className="space-y-5">
            <section className="space-y-2">
              <h3 className="text-sm font-semibold text-[#242424]">Direct chat by email</h3>
              <input
                value={startEmail}
                onChange={(event) => setStartEmail(event.currentTarget.value)}
                placeholder="user@example.com"
                className="w-full rounded border border-[#d1d1d1] px-3 py-2 text-sm focus:border-[#0078D4] focus:outline-none"
              />
              <button
                type="button"
                disabled={startModalBusy}
                onClick={() => {
                  void (async () => {
                    try {
                      setStartModalBusy(true);
                      setStartModalError(null);
                      const response = await startDirectChat(startEmail);
                      await refreshConversations(response.conversation.id);
                      setStartModalOpen(false);
                      setStartEmail("");
                    } catch (error) {
                      setStartModalError(normalizeAuthApiError(error));
                    } finally {
                      setStartModalBusy(false);
                    }
                  })();
                }}
                className="rounded bg-[#0078D4] px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[#005a9e] disabled:opacity-60"
              >
                Start Direct Chat
              </button>
            </section>

            <section className="space-y-2 border-t border-[#edebe9] pt-4">
              <h3 className="text-sm font-semibold text-[#242424]">Create group</h3>
              <input
                value={groupName}
                onChange={(event) => setGroupName(event.currentTarget.value)}
                placeholder="Group name"
                className="w-full rounded border border-[#d1d1d1] px-3 py-2 text-sm focus:border-[#0078D4] focus:outline-none"
              />
              <textarea
                value={groupEmails}
                onChange={(event) => setGroupEmails(event.currentTarget.value)}
                placeholder="member1@example.com, member2@example.com"
                rows={3}
                className="w-full rounded border border-[#d1d1d1] px-3 py-2 text-sm focus:border-[#0078D4] focus:outline-none"
              />
              <button
                type="button"
                disabled={startModalBusy}
                onClick={() => {
                  void (async () => {
                    try {
                      setStartModalBusy(true);
                      setStartModalError(null);
                      const response = await createGroupChat(groupName, parseEmails(groupEmails));
                      await refreshConversations(response.conversation.id);
                      setStartModalOpen(false);
                      setGroupName("");
                      setGroupEmails("");
                    } catch (error) {
                      setStartModalError(normalizeAuthApiError(error));
                    } finally {
                      setStartModalBusy(false);
                    }
                  })();
                }}
                className="rounded bg-[#0078D4] px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[#005a9e] disabled:opacity-60"
              >
                Create Group
              </button>
            </section>
          </div>
        </Modal>
      ) : null}

      {inviteModalOpen && selectedConversation ? (
        <Modal onClose={() => setInviteModalOpen(false)} title="Invite User to Group">
          {inviteError ? <p className="mb-3 text-sm text-[#a4262c]">{inviteError}</p> : null}
          <input
            value={inviteEmail}
            onChange={(event) => setInviteEmail(event.currentTarget.value)}
            placeholder="user@example.com"
            className="w-full rounded border border-[#d1d1d1] px-3 py-2 text-sm focus:border-[#0078D4] focus:outline-none"
          />
          <button
            type="button"
            disabled={inviteBusy}
            onClick={() => {
              void (async () => {
                try {
                  setInviteBusy(true);
                  setInviteError(null);
                  await inviteGroupMember(selectedConversation.id, inviteEmail);
                  await refreshConversations(selectedConversation.id);
                  setInviteModalOpen(false);
                  setInviteEmail("");
                } catch (error) {
                  setInviteError(normalizeAuthApiError(error));
                } finally {
                  setInviteBusy(false);
                }
              })();
            }}
            className="mt-3 rounded bg-[#0078D4] px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[#005a9e] disabled:opacity-60"
          >
            Invite
          </button>
        </Modal>
      ) : null}

      {pageError ? (
        <div className="fixed bottom-4 right-4 rounded bg-[#fde7e9] px-4 py-2 text-sm text-[#a4262c] shadow-lg">
          {pageError}
        </div>
      ) : null}
    </motion.div>
  );
}

function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/35 p-4">
      <div className="w-full max-w-[520px] rounded bg-white p-5 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#242424]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded px-2 py-1 text-sm text-[#605e5c] transition-colors hover:bg-[#f3f2f1]"
          >
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function OpenMessageLogo() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="26"
      height="26"
      fill="none"
      viewBox="0 0 256 256"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="m127 10h-0.51c-58.49 0-109.2 50.47-109.2 110.3 0 23.84 7.07 45.93 20.09 62.84l-20.35 62.87 68.93-25.73c13.19 5.84 26.48 8.51 40.8 8.51 8.3 0 16.39-1.09 22.94-2.54l-4.96-19.95c-5.52 1.32-10.94 1.83-17.4 1.83-11.33 0-21.39-2.03-30.3-5.7l18.51-68.65c-10.43-5.39-16.2-13.56-16.2-25.45 0-15.4 12.36-29.06 27.41-29.06h0.51c16.08 0 28.04 14.66 28.04 29.06 0 11.04-6.37 20.12-16.3 25.17l24.24 89.62c40.7-15.1 74.12-52.95 74.12-102.8 0-59.82-49.21-110.3-110.4-110.3zm49.42 182.8-13.49-50.33c9.3-10.69 13.04-20.63 13.04-33.52 0-26.78-21.19-50.22-49.15-50.22h-0.51c-26.29 0-47.99 21.89-47.99 50.06 0 13.16 5.01 24.09 13.7 33.83l-16.69 58.97-24.51 9.11 10.23-32.1c-14.23-16.2-22.83-32.9-22.83-57.7 0-47.95 39.55-90.68 88.27-90.68h0.51c49.72 0 87.9 41.93 87.9 89.98 0 29.38-15.2 55.76-38.48 72.6z"
        fill="url(#openMessageGradient)"
      />
      <defs>
        <linearGradient
          id="openMessageGradient"
          x1="42.35"
          x2="205.4"
          y1="214.3"
          y2="38.95"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#1A986A" offset="0" />
          <stop stopColor="#7ABB5C" offset=".66" />
          <stop stopColor="#A1CE57" offset="1" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function PageCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#f3f2f1] px-4 py-10">
      <div className="mx-auto w-full max-w-[860px] rounded bg-white p-6 shadow-[0_2px_8px_rgba(0,0,0,0.12)]">
        <h1 className="text-2xl font-semibold text-[#242424]">{title}</h1>
        <p className="mt-1 text-sm text-[#605e5c]">{subtitle}</p>
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}

export function ProfileDetails({
  user,
  joinedAt,
}: {
  user: { firstName: string; lastName: string; email: string };
  joinedAt: string;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Info label="First Name" value={user.firstName} />
      <Info label="Last Name" value={user.lastName} />
      <Info label="Email" value={user.email} />
      <Info label="Joined" value={formatProfileDate(joinedAt)} />
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-[#edebe9] bg-[#faf9f8] p-3">
      <p className="text-xs font-medium uppercase tracking-wide text-[#605e5c]">{label}</p>
      <p className="mt-1 text-sm text-[#242424]">{value}</p>
    </div>
  );
}
