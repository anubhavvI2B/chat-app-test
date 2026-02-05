/**
 * Database Seeding Module
 *
 * Loads initial data into WatermelonDB on first app launch.
 *
 * WatermelonDB Rules Enforced:
 * - All writes inside database.write() blocks (Writers)
 * - Multiple operations use prepareCreate() + batch() for atomicity
 * - No individual writes outside of batching
 *
 * Data Source:
 * - Currently: Local mock JSON files
 * - Future: Can swap to server API by implementing DataProvider
 */

import database from './index';
import Conversation from './models/Conversation';
import Message from './models/Message';

// Types for chat data
export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  content: string;
  isSent: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ChatData {
  type: string;
  conversationId: string;
  title: string;
  participants: string[];
  lastMessage: string | null;
  lastUpdated: number;
  messages: ChatMessage[];
}

export type SeedProgressCallback = (message: string) => void;

/**
 * Result of seeding operation with timing info
 */
export interface SeedResult {
  totalTimeMs: number;
  conversationCount: number;
  messageCount: number;
}

/**
 * Data Provider Interface
 * Allows swapping data source without changing seeding logic.
 */
export interface DataProvider {
  fetchInitialData(): Promise<ChatData[]>;
}

/**
 * Local data provider - loads from JSON files
 */
class LocalDataProvider implements DataProvider {
  async fetchInitialData(): Promise<ChatData[]> {
    const p2pChat1: ChatData = require('./mock/p2pChat.json');
    const p2pChat2: ChatData = require('./mock/p2pChat2.json');
    const groupChat: ChatData = require('./mock/groupChat.json');
    return [p2pChat1, p2pChat2, groupChat];
  }
}

// Current data provider - swap this for server provider when ready
const dataProvider: DataProvider = new LocalDataProvider();

/**
 * Seed the database with initial data
 *
 * Called by DatabaseInitializer on first launch only.
 * Uses batched writes for atomic operations.
 * Returns timing and count information.
 */
export async function seedDatabase(
  onProgress?: SeedProgressCallback,
): Promise<SeedResult> {
  const startTime = Date.now();
  let totalMessageCount = 0;

  onProgress?.('Fetching initial data...');
  const allChats = await dataProvider.fetchInitialData();

  onProgress?.('Starting database seed...');

  const messagesCollection = database.get<Message>('messages');
  const conversationsCollection = database.get<Conversation>('conversations');

  for (let i = 0; i < allChats.length; i++) {
    const chat = allChats[i];
    const {conversationId, title, participants, messages, lastMessage} = chat;

    onProgress?.(`Creating conversation ${i + 1}/${allChats.length}: ${title}`);

    const BATCH_SIZE = 500;
    const totalMessages = messages.length;
    totalMessageCount += totalMessages;

    // First batch: conversation + initial messages (atomic)
    const firstBatch = messages.slice(0, Math.min(BATCH_SIZE, totalMessages));

    await database.write(async () => {
      await database.batch(
        // Create conversation
        conversationsCollection.prepareCreate(conv => {
          conv._raw.id = conversationId;
          conv.title = title;
          conv.participantIds = participants.join(',');
          conv.lastMessage = lastMessage || null;
        }),
        // Create first batch of messages
        ...firstBatch.map(msg =>
          messagesCollection.prepareCreate(m => {
            m._raw.id = msg.id;
            m.content = msg.content;
            m.senderId = msg.senderId;
            m.conversationId = msg.conversationId;
            m.isSent = msg.isSent;
          }),
        ),
      );
    });

    onProgress?.(
      `${title}: ${Math.min(BATCH_SIZE, totalMessages)}/${totalMessages} messages`,
    );

    // Remaining batches
    for (let j = BATCH_SIZE; j < totalMessages; j += BATCH_SIZE) {
      const batch = messages.slice(j, Math.min(j + BATCH_SIZE, totalMessages));
      const progress = Math.min(j + BATCH_SIZE, totalMessages);

      onProgress?.(`${title}: ${progress}/${totalMessages} messages`);

      await database.write(async () => {
        await database.batch(
          ...batch.map(msg =>
            messagesCollection.prepareCreate(m => {
              m._raw.id = msg.id;
              m.content = msg.content;
              m.senderId = msg.senderId;
              m.conversationId = msg.conversationId;
              m.isSent = msg.isSent;
            }),
          ),
        );
      });

      // Allow UI updates
      await new Promise<void>(r => setTimeout(r, 10));
    }

    onProgress?.(`Done: ${title} (${totalMessages} messages)`);
  }

  const totalTimeMs = Date.now() - startTime;
  onProgress?.('Database seeding complete!');

  return {
    totalTimeMs,
    conversationCount: allChats.length,
    messageCount: totalMessageCount,
  };
}

/**
 * Clear all database data
 * Used for reset functionality - triggers re-seeding on next init
 */
export async function clearDatabase(): Promise<void> {
  await database.write(async () => {
    await database.unsafeResetDatabase();
  });
  console.log('[seed] Database cleared');
}
