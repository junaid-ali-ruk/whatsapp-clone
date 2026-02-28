import { API_BASE_URL, AuthApiRequestError, normalizeAuthApiError } from "../auth/api";
import type {
  ChatConversationResponse,
  ChatConversationsResponse,
  ChatInviteResponse,
  ChatMessageResponse,
  ChatMessagesResponse,
  ChatProfileResponse,
} from "./types";

const CHAT_ENDPOINTS = {
  conversations: "/api/chat/conversations",
  directStart: "/api/chat/direct/start",
  groups: "/api/chat/groups",
} as const;

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) {
    return {};
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return { message: "Invalid server response." };
  }
}

async function requestChat<TResponse>(endpoint: string, init: RequestInit): Promise<TResponse> {
  const headers = new Headers(init.headers);
  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }
  if (!headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      credentials: "include",
      ...init,
      headers,
    });
  } catch (error) {
    throw new AuthApiRequestError(
      "Cannot connect to server. Please make sure backend is running.",
      0,
      error,
    );
  }

  const data = await readJson(response);
  if (!response.ok) {
    throw new AuthApiRequestError(normalizeAuthApiError(data), response.status, data);
  }

  return data as TResponse;
}

export async function fetchConversations(): Promise<ChatConversationsResponse> {
  return requestChat<ChatConversationsResponse>(CHAT_ENDPOINTS.conversations, {
    method: "GET",
  });
}

export async function startDirectChat(email: string): Promise<ChatConversationResponse> {
  return requestChat<ChatConversationResponse>(CHAT_ENDPOINTS.directStart, {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export async function createGroupChat(
  name: string,
  memberEmails: string[],
): Promise<ChatConversationResponse> {
  return requestChat<ChatConversationResponse>(CHAT_ENDPOINTS.groups, {
    method: "POST",
    body: JSON.stringify({ name, memberEmails }),
  });
}

export async function inviteGroupMember(
  conversationId: string,
  email: string,
): Promise<ChatInviteResponse> {
  return requestChat<ChatInviteResponse>(`/api/chat/groups/${conversationId}/invite`, {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export async function fetchConversationMessages(
  conversationId: string,
): Promise<ChatMessagesResponse> {
  return requestChat<ChatMessagesResponse>(
    `/api/chat/conversations/${conversationId}/messages`,
    {
      method: "GET",
    },
  );
}

export async function sendConversationMessage(
  conversationId: string,
  content: string,
): Promise<ChatMessageResponse> {
  return requestChat<ChatMessageResponse>(
    `/api/chat/conversations/${conversationId}/messages`,
    {
      method: "POST",
      body: JSON.stringify({ content }),
    },
  );
}

export async function fetchUserProfile(userId: string): Promise<ChatProfileResponse> {
  return requestChat<ChatProfileResponse>(`/api/chat/users/${userId}/profile`, {
    method: "GET",
  });
}
