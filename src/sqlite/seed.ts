/**
 * Seed function for SQLite database
 * Creates test data matching WatermelonDB seed for fair comparison
 */

import {
  initDatabase,
  bulkInsertMessages,
  clearMessages,
  getOrCreateConversation,
  getMessageCount,
} from './database';

const SENDERS = ['user1', 'user2', 'user3', 'user4', 'user5'];

const MESSAGE_TEMPLATES = [
  'Hey, how are you?',
  'I am doing great, thanks for asking!',
  'Did you see the latest updates?',
  'Yes, they look amazing!',
  'We should catch up soon.',
  'Absolutely, let me know when you are free.',
  'How about this weekend?',
  'Sounds perfect!',
  'Great, see you then!',
  'Looking forward to it!',
  'By the way, did you finish the project?',
  'Almost done, just some final touches.',
  'Nice! Can not wait to see the result.',
  'I will share it with you tomorrow.',
  'Perfect, thanks!',
  'No problem at all.',
  'Have a great evening!',
  'You too! Talk soon.',
  'Good morning!',
  'Good morning! Ready for the day?',
];

function getRandomMessage(): string {
  const template = MESSAGE_TEMPLATES[Math.floor(Math.random() * MESSAGE_TEMPLATES.length)];
  return template;
}

function getRandomSender(): string {
  return SENDERS[Math.floor(Math.random() * SENDERS.length)];
}

export interface SeedOptions {
  conversationId: string;
  messageCount: number;
  title?: string;
}

export interface SeedResult {
  success: boolean;
  messageCount: number;
  totalTime: number;
  messagesPerSecond: number;
}

/**
 * Seed SQLite database with test messages
 */
export function seedSQLiteDatabase(options: SeedOptions): SeedResult {
  const {conversationId, messageCount, title = 'SQLite Test Chat'} = options;

  console.log(`[SQLite Seed] Starting seed for ${messageCount} messages...`);
  const startTime = performance.now();

  try {
    // Initialize database
    initDatabase();

    // Create conversation
    getOrCreateConversation(conversationId, title, SENDERS);

    // Check existing count
    const existingCount = getMessageCount(conversationId);
    if (existingCount >= messageCount) {
      console.log(`[SQLite Seed] Already has ${existingCount} messages, skipping seed`);
      return {
        success: true,
        messageCount: existingCount,
        totalTime: 0,
        messagesPerSecond: 0,
      };
    }

    // Generate messages
    const messages = [];
    const now = Date.now();
    const timeSpan = 30 * 24 * 60 * 60 * 1000; // 30 days

    for (let i = 0; i < messageCount; i++) {
      const createdAt = now - timeSpan + Math.floor((i / messageCount) * timeSpan);
      messages.push({
        content: `${getRandomMessage()} [SQLite #${i + 1}]`,
        sender_id: getRandomSender(),
        conversation_id: conversationId,
        is_sent: true,
        created_at: createdAt,
      });
    }

    // Bulk insert
    const {count, totalTime: insertTime} = bulkInsertMessages(messages);

    const totalTime = performance.now() - startTime;
    const messagesPerSecond = count / (totalTime / 1000);

    console.log(`[SQLite Seed] Completed: ${count} messages in ${totalTime.toFixed(0)}ms`);
    console.log(`[SQLite Seed] Rate: ${messagesPerSecond.toFixed(0)} messages/second`);

    return {
      success: true,
      messageCount: count,
      totalTime,
      messagesPerSecond,
    };
  } catch (error) {
    console.error('[SQLite Seed] Error:', error);
    return {
      success: false,
      messageCount: 0,
      totalTime: performance.now() - startTime,
      messagesPerSecond: 0,
    };
  }
}

/**
 * Clear and reseed the database
 */
export function resetAndSeedSQLite(options: SeedOptions): SeedResult {
  initDatabase();
  clearMessages();
  return seedSQLiteDatabase(options);
}

export default {
  seedSQLiteDatabase,
  resetAndSeedSQLite,
};
