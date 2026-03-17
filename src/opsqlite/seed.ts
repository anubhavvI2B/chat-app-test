/**
 * Seed data for OP-SQLite benchmark testing
 */

import {
  initOPSQLiteDatabase,
  getOrCreateOPSQLiteConversation,
  bulkInsertOPSQLiteMessages,
  clearOPSQLiteMessages,
  OPSQLiteMessage,
} from './database';

export interface SeedOptions {
  conversationId: string;
  messageCount: number;
  title: string;
}

export interface SeedResult {
  totalTime: number;
  messageCount: number;
}

/**
 * Generate sample messages for testing
 */
function generateMessages(conversationId: string, count: number): Omit<OPSQLiteMessage, 'id' | 'updated_at'>[] {
  const messages: Omit<OPSQLiteMessage, 'id' | 'updated_at'>[] = [];
  const now = Date.now();
  const oneDay = 24 * 60 * 60 * 1000;

  const sampleMessages = [
    'Hey, how are you doing?',
    'I was thinking about the project deadline.',
    'Did you see the latest updates?',
    'That sounds great!',
    'Let me check and get back to you.',
    'Sure, I can help with that.',
    'What time works for you?',
    'I just finished the task.',
    'Can we discuss this later?',
    'Thanks for the update!',
    'I agree with your approach.',
    'Let me know if you need anything.',
    'The meeting went well.',
    'I have some ideas to share.',
    'Looking forward to it!',
  ];

  for (let i = 0; i < count; i++) {
    // Spread messages over 30 days
    const daysAgo = Math.floor((i / count) * 30);
    const timestamp = now - (daysAgo * oneDay) - Math.random() * oneDay;

    messages.push({
      content: `[OP-SQLite] ${sampleMessages[i % sampleMessages.length]} (#${i + 1})`,
      sender_id: `user${(i % 5) + 1}`,
      conversation_id: conversationId,
      is_sent: true,
      created_at: timestamp,
    });
  }

  // Sort by timestamp (oldest first) then reverse for newest first
  return messages.sort((a, b) => b.created_at - a.created_at);
}

/**
 * Seed OP-SQLite database with test data
 */
export function seedOPSQLiteDatabase(options: SeedOptions): SeedResult {
  const startTime = performance.now();

  // Initialize database
  initOPSQLiteDatabase();

  // Create conversation
  getOrCreateOPSQLiteConversation(
    options.conversationId,
    options.title,
    ['user1', 'user2', 'user3', 'user4', 'user5'],
  );

  // Generate and insert messages
  const messages = generateMessages(options.conversationId, options.messageCount);
  const {count} = bulkInsertOPSQLiteMessages(messages);

  const totalTime = performance.now() - startTime;

  console.log(`[OP-SQLite Seed] Seeded ${count} messages in ${totalTime.toFixed(2)}ms`);

  return {
    totalTime,
    messageCount: count,
  };
}

/**
 * Clear and reseed OP-SQLite database
 */
export function resetAndSeedOPSQLite(options: SeedOptions): SeedResult {
  // Initialize database
  initOPSQLiteDatabase();

  // Clear existing messages
  clearOPSQLiteMessages();

  // Seed new data
  return seedOPSQLiteDatabase(options);
}

export default {
  seedOPSQLiteDatabase,
  resetAndSeedOPSQLite,
};
