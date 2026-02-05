/**
 * Raw SQLite Database Implementation
 * Using react-native-quick-sqlite for comparison with WatermelonDB
 */

import {open, QuickSQLiteConnection} from 'react-native-quick-sqlite';

let db: QuickSQLiteConnection | null = null;

// Message interface (matching WatermelonDB model)
export interface SQLiteMessage {
  id: string;
  content: string;
  sender_id: string;
  conversation_id: string;
  is_sent: boolean;
  created_at: number;
  updated_at: number;
}

// Conversation interface
export interface SQLiteConversation {
  id: string;
  title: string;
  last_message: string | null;
  participant_ids: string;
  created_at: number;
  updated_at: number;
}

/**
 * Initialize the SQLite database
 */
export async function initDatabase(): Promise<QuickSQLiteConnection> {
  if (db) {
    return db;
  }

  const startTime = performance.now();

  db = open({
    name: 'chatapp_sqlite.db',
  });

  // Create tables with indexes
  db.execute(`
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      content TEXT NOT NULL,
      sender_id TEXT NOT NULL,
      conversation_id TEXT NOT NULL,
      is_sent INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `);

  db.execute(`
    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      last_message TEXT,
      participant_ids TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `);

  // Create indexes for performance
  db.execute(`
    CREATE INDEX IF NOT EXISTS idx_messages_conversation_id 
    ON messages(conversation_id)
  `);

  db.execute(`
    CREATE INDEX IF NOT EXISTS idx_messages_created_at 
    ON messages(created_at)
  `);

  // Compound index (most important for chat queries)
  db.execute(`
    CREATE INDEX IF NOT EXISTS idx_messages_conversation_created 
    ON messages(conversation_id, created_at DESC)
  `);

  const initTime = performance.now() - startTime;
  console.log(`[SQLite] Database initialized in ${initTime.toFixed(2)}ms`);

  return db;
}

/**
 * Get database instance
 */
export function getDatabase(): QuickSQLiteConnection {
  if (!db) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return db;
}

/**
 * Close database connection
 */
export function closeDatabase(): void {
  if (db) {
    db.close();
    db = null;
  }
}

/**
 * Generate a UUID (simple implementation)
 */
export function generateId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// ============================================
// Query Functions
// ============================================

/**
 * Get messages for a conversation with pagination (cursor-based)
 */
export function getMessages(
  conversationId: string,
  limit: number = 30,
  beforeTimestamp?: number,
): {messages: SQLiteMessage[]; queryTime: number} {
  const database = getDatabase();
  const startTime = performance.now();

  let result;

  if (beforeTimestamp) {
    result = database.execute(
      `SELECT * FROM messages 
       WHERE conversation_id = ? AND created_at < ?
       ORDER BY created_at DESC 
       LIMIT ?`,
      [conversationId, beforeTimestamp, limit],
    );
  } else {
    result = database.execute(
      `SELECT * FROM messages 
       WHERE conversation_id = ? 
       ORDER BY created_at DESC 
       LIMIT ?`,
      [conversationId, limit],
    );
  }

  const queryTime = performance.now() - startTime;

  const messages: SQLiteMessage[] = [];
  if (result.rows && result.rows.length > 0) {
    for (let i = 0; i < result.rows.length; i++) {
      const row = result.rows.item(i);
      messages.push({
        id: row.id,
        content: row.content,
        sender_id: row.sender_id,
        conversation_id: row.conversation_id,
        is_sent: row.is_sent === 1,
        created_at: row.created_at,
        updated_at: row.updated_at,
      });
    }
  }

  return {messages, queryTime};
}

/**
 * Get message count for a conversation
 */
export function getMessageCount(conversationId: string): number {
  const database = getDatabase();
  const result = database.execute(
    'SELECT COUNT(*) as count FROM messages WHERE conversation_id = ?',
    [conversationId],
  );
  return result.rows?.item(0)?.count || 0;
}

/**
 * Insert a new message
 */
export function insertMessage(
  conversationId: string,
  content: string,
  senderId: string,
): {message: SQLiteMessage; insertTime: number} {
  const database = getDatabase();
  const startTime = performance.now();

  const id = generateId();
  const now = Date.now();

  database.execute(
    `INSERT INTO messages (id, content, sender_id, conversation_id, is_sent, created_at, updated_at)
     VALUES (?, ?, ?, ?, 1, ?, ?)`,
    [id, content, senderId, conversationId, now, now],
  );

  const insertTime = performance.now() - startTime;

  return {
    message: {
      id,
      content,
      sender_id: senderId,
      conversation_id: conversationId,
      is_sent: true,
      created_at: now,
      updated_at: now,
    },
    insertTime,
  };
}

/**
 * Bulk insert messages (for seeding/testing)
 */
export function bulkInsertMessages(
  messages: Omit<SQLiteMessage, 'id' | 'updated_at'>[],
): {count: number; totalTime: number} {
  const database = getDatabase();
  const startTime = performance.now();

  // Use transaction for better performance
  database.execute('BEGIN TRANSACTION');

  try {
    for (const msg of messages) {
      const id = generateId();
      const now = Date.now();
      database.execute(
        `INSERT OR REPLACE INTO messages (id, content, sender_id, conversation_id, is_sent, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, msg.content, msg.sender_id, msg.conversation_id, msg.is_sent ? 1 : 0, msg.created_at, now],
      );
    }
    database.execute('COMMIT');
  } catch (error) {
    database.execute('ROLLBACK');
    throw error;
  }

  const totalTime = performance.now() - startTime;
  return {count: messages.length, totalTime};
}

/**
 * Clear all messages (for testing)
 */
export function clearMessages(): void {
  const database = getDatabase();
  database.execute('DELETE FROM messages');
}

/**
 * Create or get a conversation
 */
export function getOrCreateConversation(
  id: string,
  title: string,
  participantIds: string[],
): SQLiteConversation {
  const database = getDatabase();

  // Check if exists
  const existing = database.execute(
    'SELECT * FROM conversations WHERE id = ?',
    [id],
  );

  if (existing.rows && existing.rows.length > 0) {
    const row = existing.rows.item(0);
    return {
      id: row.id,
      title: row.title,
      last_message: row.last_message,
      participant_ids: row.participant_ids,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }

  // Create new
  const now = Date.now();
  database.execute(
    `INSERT INTO conversations (id, title, last_message, participant_ids, created_at, updated_at)
     VALUES (?, ?, NULL, ?, ?, ?)`,
    [id, title, JSON.stringify(participantIds), now, now],
  );

  return {
    id,
    title,
    last_message: null,
    participant_ids: JSON.stringify(participantIds),
    created_at: now,
    updated_at: now,
  };
}

export default {
  initDatabase,
  getDatabase,
  closeDatabase,
  getMessages,
  getMessageCount,
  insertMessage,
  bulkInsertMessages,
  clearMessages,
  getOrCreateConversation,
  generateId,
};
