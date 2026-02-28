import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "../../db/client";
import {
  conversationMembers,
  conversations,
  conversationMessages,
  directConversations,
  users,
  type UserRecord,
} from "../../db/schema";
import { generateId, normalizeEmail } from "../../lib/security";

export class ChatServiceError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "ChatServiceError";
    this.statusCode = statusCode;
  }
}

export type ChatUser = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
};

export type ChatMessage = {
  id: string;
  conversationId: string;
  content: string;
  createdAt: string;
  sender: ChatUser;
};

export type ChatConversationSummary = {
  id: string;
  type: "direct" | "group";
  name: string;
  ownerId: string | null;
  participants: ChatUser[];
  updatedAt: string;
  lastMessage: {
    id: string;
    content: string;
    createdAt: string;
    senderId: string;
  } | null;
};

export type ChatUserProfile = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  joinedAt: string;
};

function toChatUser(user: Pick<UserRecord, "id" | "firstName" | "lastName" | "email">): ChatUser {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
  };
}

async function findVerifiedUserByEmail(email: string): Promise<UserRecord | null> {
  const normalizedEmail = normalizeEmail(email);
  const rows = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  const user = rows[0] ?? null;
  if (!user || !user.emailVerified) {
    return null;
  }

  return user;
}

export class ChatService {
  private async ensureConversationMember(
    conversationId: string,
    userId: string,
  ): Promise<{ type: "direct" | "group"; ownerId: string | null }> {
    const rows = await db
      .select({
        conversationId: conversations.id,
        type: conversations.type,
        ownerId: conversations.ownerId,
      })
      .from(conversationMembers)
      .innerJoin(conversations, eq(conversationMembers.conversationId, conversations.id))
      .where(
        and(
          eq(conversationMembers.conversationId, conversationId),
          eq(conversationMembers.userId, userId),
        ),
      )
      .limit(1);

    const row = rows[0];
    if (!row) {
      throw new ChatServiceError("Conversation not found.", 404);
    }

    if (row.type !== "direct" && row.type !== "group") {
      throw new ChatServiceError("Unsupported conversation type.", 500);
    }

    return { type: row.type, ownerId: row.ownerId };
  }

  private async getConversationSummariesByIds(
    currentUserId: string,
    conversationIds: string[],
  ): Promise<ChatConversationSummary[]> {
    if (conversationIds.length === 0) {
      return [];
    }

    const conversationRows = await db
      .select()
      .from(conversations)
      .where(inArray(conversations.id, conversationIds));

    const participantRows = await db
      .select({
        conversationId: conversationMembers.conversationId,
        user: users,
      })
      .from(conversationMembers)
      .innerJoin(users, eq(conversationMembers.userId, users.id))
      .where(inArray(conversationMembers.conversationId, conversationIds));

    const lastMessages = await db
      .select()
      .from(conversationMessages)
      .where(inArray(conversationMessages.conversationId, conversationIds))
      .orderBy(desc(conversationMessages.createdAt));

    const participantsByConversation = new Map<string, ChatUser[]>();
    for (const row of participantRows) {
      const list = participantsByConversation.get(row.conversationId) ?? [];
      list.push(toChatUser(row.user));
      participantsByConversation.set(row.conversationId, list);
    }

    const lastMessageByConversation = new Map<string, (typeof lastMessages)[number]>();
    for (const message of lastMessages) {
      if (!lastMessageByConversation.has(message.conversationId)) {
        lastMessageByConversation.set(message.conversationId, message);
      }
    }

    const byId = new Map(conversationRows.map((row) => [row.id, row]));

    const summaries = conversationIds
      .map((id) => byId.get(id))
      .filter((row): row is (typeof conversationRows)[number] => Boolean(row))
      .map((conversation) => {
        const participants = participantsByConversation.get(conversation.id) ?? [];
        const lastMessage = lastMessageByConversation.get(conversation.id) ?? null;

        const type: ChatConversationSummary["type"] =
          conversation.type === "group" ? "group" : "direct";
        const directPeer = participants.find((participant) => participant.id !== currentUserId);

        const name =
          type === "group"
            ? conversation.name?.trim() || "Unnamed Group"
            : directPeer
              ? `${directPeer.firstName} ${directPeer.lastName}`.trim() || directPeer.email
              : "Direct Chat";

        return {
          id: conversation.id,
          type,
          name,
          ownerId: conversation.ownerId,
          participants,
          updatedAt: conversation.updatedAt.toISOString(),
          lastMessage: lastMessage
            ? {
                id: lastMessage.id,
                content: lastMessage.content,
                createdAt: lastMessage.createdAt.toISOString(),
                senderId: lastMessage.senderId,
              }
            : null,
        };
      });

    return summaries.sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );
  }

  async listConversations(currentUserId: string): Promise<ChatConversationSummary[]> {
    const memberships = await db
      .select({
        conversationId: conversationMembers.conversationId,
      })
      .from(conversationMembers)
      .innerJoin(conversations, eq(conversationMembers.conversationId, conversations.id))
      .where(eq(conversationMembers.userId, currentUserId))
      .orderBy(desc(conversations.updatedAt));

    const ids = memberships.map((row) => row.conversationId);
    return this.getConversationSummariesByIds(currentUserId, ids);
  }

  async startDirectConversation(
    currentUserId: string,
    targetEmail: string,
  ): Promise<ChatConversationSummary> {
    const target = await findVerifiedUserByEmail(targetEmail);
    if (!target) {
      throw new ChatServiceError("User does not exist.", 404);
    }

    if (target.id === currentUserId) {
      throw new ChatServiceError("You cannot start a chat with yourself.", 400);
    }

    const [userAId, userBId]: [string, string] =
      currentUserId < target.id
        ? [currentUserId, target.id]
        : [target.id, currentUserId];

    const existing = await db
      .select({
        conversationId: directConversations.conversationId,
      })
      .from(directConversations)
      .where(
        and(
          eq(directConversations.userAId, userAId),
          eq(directConversations.userBId, userBId),
        ),
      )
      .limit(1);

    const existingConversationId = existing[0]?.conversationId;
    if (existingConversationId) {
      const summaries = await this.getConversationSummariesByIds(currentUserId, [existingConversationId]);
      const summary = summaries[0];
      if (!summary) {
        throw new ChatServiceError("Conversation not found.", 404);
      }
      return summary;
    }

    const now = new Date();
    const conversationId = generateId();

    try {
      await db.transaction(async (tx) => {
        await tx.insert(conversations).values({
          id: conversationId,
          type: "direct",
          name: null,
          ownerId: null,
          createdAt: now,
          updatedAt: now,
        });

        await tx.insert(directConversations).values({
          conversationId,
          userAId,
          userBId,
          createdAt: now,
        });

        await tx.insert(conversationMembers).values([
          {
            conversationId,
            userId: userAId,
            role: "member",
            joinedAt: now,
          },
          {
            conversationId,
            userId: userBId,
            role: "member",
            joinedAt: now,
          },
        ]);
      });
    } catch (error) {
      const maybeCode =
        typeof error === "object" && error !== null && "code" in error
          ? String((error as { code?: string }).code ?? "")
          : "";

      if (maybeCode !== "23505") {
        throw error;
      }

      const raceExisting = await db
        .select({
          conversationId: directConversations.conversationId,
        })
        .from(directConversations)
        .where(
          and(
            eq(directConversations.userAId, userAId),
            eq(directConversations.userBId, userBId),
          ),
        )
        .limit(1);

      const racedId = raceExisting[0]?.conversationId;
      if (!racedId) {
        throw error;
      }

      const racedSummary = await this.getConversationSummariesByIds(currentUserId, [racedId]);
      const summary = racedSummary[0];
      if (!summary) {
        throw new ChatServiceError("Conversation not found.", 404);
      }
      return summary;
    }

    const summaries = await this.getConversationSummariesByIds(currentUserId, [conversationId]);
    const summary = summaries[0];
    if (!summary) {
      throw new ChatServiceError("Conversation not found.", 404);
    }

    return summary;
  }

  async createGroupConversation(
    ownerId: string,
    name: string,
    memberEmails: string[],
  ): Promise<ChatConversationSummary> {
    const trimmedName = name.trim();
    if (trimmedName.length < 2 || trimmedName.length > 80) {
      throw new ChatServiceError("Group name must be between 2 and 80 characters.", 400);
    }

    const normalizedEmails = Array.from(
      new Set(
        memberEmails
          .map((email) => normalizeEmail(email))
          .filter((email) => email.length > 0),
      ),
    );

    if (normalizedEmails.length === 0) {
      throw new ChatServiceError("Add at least one member email.", 400);
    }

    const memberRows = await db
      .select()
      .from(users)
      .where(inArray(users.email, normalizedEmails));

    const byEmail = new Map(memberRows.map((row) => [row.email, row]));
    const missing = normalizedEmails.filter((email) => !byEmail.has(email));
    if (missing.length > 0) {
      throw new ChatServiceError("One or more users do not exist.", 404);
    }

    const memberIds = Array.from(new Set([ownerId, ...memberRows.map((row) => row.id)]));
    if (memberIds.length < 2) {
      throw new ChatServiceError("A group must have at least two members.", 400);
    }

    const now = new Date();
    const conversationId = generateId();

    await db.transaction(async (tx) => {
      await tx.insert(conversations).values({
        id: conversationId,
        type: "group",
        name: trimmedName,
        ownerId,
        createdAt: now,
        updatedAt: now,
      });

      await tx.insert(conversationMembers).values(
        memberIds.map((userId) => ({
          conversationId,
          userId,
          role: userId === ownerId ? "owner" : "member",
          joinedAt: now,
        })),
      );
    });

    const summaries = await this.getConversationSummariesByIds(ownerId, [conversationId]);
    const summary = summaries[0];
    if (!summary) {
      throw new ChatServiceError("Conversation not found.", 404);
    }

    return summary;
  }

  async inviteGroupMember(ownerId: string, conversationId: string, email: string): Promise<void> {
    const membership = await this.ensureConversationMember(conversationId, ownerId);

    if (membership.type !== "group") {
      throw new ChatServiceError("Only group chats can be invited to.", 400);
    }

    if (membership.ownerId !== ownerId) {
      throw new ChatServiceError("Only the group owner can invite users.", 403);
    }

    const invitee = await findVerifiedUserByEmail(email);
    if (!invitee) {
      throw new ChatServiceError("User does not exist.", 404);
    }

    const existing = await db
      .select({
        userId: conversationMembers.userId,
      })
      .from(conversationMembers)
      .where(
        and(
          eq(conversationMembers.conversationId, conversationId),
          eq(conversationMembers.userId, invitee.id),
        ),
      )
      .limit(1);

    if (existing[0]) {
      throw new ChatServiceError("User is already a group member.", 409);
    }

    const now = new Date();
    await db.transaction(async (tx) => {
      await tx.insert(conversationMembers).values({
        conversationId,
        userId: invitee.id,
        role: "member",
        joinedAt: now,
      });

      await tx
        .update(conversations)
        .set({ updatedAt: now })
        .where(eq(conversations.id, conversationId));
    });
  }

  async listConversationMessages(
    currentUserId: string,
    conversationId: string,
  ): Promise<ChatMessage[]> {
    await this.ensureConversationMember(conversationId, currentUserId);

    const rows = await db
      .select({
        message: conversationMessages,
        sender: users,
      })
      .from(conversationMessages)
      .innerJoin(users, eq(conversationMessages.senderId, users.id))
      .where(eq(conversationMessages.conversationId, conversationId))
      .orderBy(asc(conversationMessages.createdAt));

    return rows.map((row) => ({
      id: row.message.id,
      conversationId: row.message.conversationId,
      content: row.message.content,
      createdAt: row.message.createdAt.toISOString(),
      sender: toChatUser(row.sender),
    }));
  }

  async sendMessage(
    currentUserId: string,
    conversationId: string,
    content: string,
  ): Promise<ChatMessage> {
    const trimmed = content.trim();
    if (!trimmed) {
      throw new ChatServiceError("Message cannot be empty.", 400);
    }
    if (trimmed.length > 4000) {
      throw new ChatServiceError("Message is too long.", 400);
    }

    await this.ensureConversationMember(conversationId, currentUserId);

    const now = new Date();
    const messageId = generateId();

    await db.transaction(async (tx) => {
      await tx.insert(conversationMessages).values({
        id: messageId,
        conversationId,
        senderId: currentUserId,
        content: trimmed,
        createdAt: now,
      });

      await tx
        .update(conversations)
        .set({ updatedAt: now })
        .where(eq(conversations.id, conversationId));
    });

    const senderRows = await db.select().from(users).where(eq(users.id, currentUserId)).limit(1);
    const sender = senderRows[0];
    if (!sender) {
      throw new ChatServiceError("Sender not found.", 404);
    }

    return {
      id: messageId,
      conversationId,
      content: trimmed,
      createdAt: now.toISOString(),
      sender: toChatUser(sender),
    };
  }

  async getUserProfile(currentUserId: string, targetUserId: string): Promise<ChatUserProfile> {
    if (currentUserId !== targetUserId) {
      const mineMemberships = await db
        .select({
          conversationId: conversationMembers.conversationId,
        })
        .from(conversationMembers)
        .where(eq(conversationMembers.userId, currentUserId));

      const mineConversationIds = mineMemberships.map((row) => row.conversationId);
      if (mineConversationIds.length === 0) {
        throw new ChatServiceError("Profile not available.", 403);
      }

      const shared = await db
        .select({
          conversationId: conversationMembers.conversationId,
        })
        .from(conversationMembers)
        .where(
          and(
            eq(conversationMembers.userId, targetUserId),
            inArray(conversationMembers.conversationId, mineConversationIds),
          ),
        )
        .limit(1);

      if (!shared[0]) {
        throw new ChatServiceError("Profile not available.", 403);
      }
    }

    const rows = await db.select().from(users).where(eq(users.id, targetUserId)).limit(1);
    const user = rows[0];
    if (!user) {
      throw new ChatServiceError("User does not exist.", 404);
    }

    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      joinedAt: user.createdAt.toISOString(),
    };
  }
}

export const chatService = new ChatService();
