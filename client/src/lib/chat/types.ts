export type ChatUser = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
};

export type ChatConversationType = "direct" | "group";

export type ChatLastMessage = {
  id: string;
  content: string;
  createdAt: string;
  senderId: string;
};

export type ChatConversation = {
  id: string;
  type: ChatConversationType;
  name: string;
  ownerId: string | null;
  participants: ChatUser[];
  updatedAt: string;
  lastMessage: ChatLastMessage | null;
};

export type ChatMessage = {
  id: string;
  conversationId: string;
  content: string;
  createdAt: string;
  sender: ChatUser;
};

export type ChatUserProfile = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  joinedAt: string;
};

export type ChatConversationsResponse = {
  conversations: ChatConversation[];
};

export type ChatMessagesResponse = {
  messages: ChatMessage[];
};

export type ChatConversationResponse = {
  conversation: ChatConversation;
};

export type ChatProfileResponse = {
  profile: ChatUserProfile;
};

export type ChatMessageResponse = {
  message: ChatMessage;
};

export type ChatInviteResponse = {
  message: string;
};
