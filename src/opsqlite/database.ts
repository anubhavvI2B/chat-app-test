/**
 * OP-SQLite Database Implementation
 * Using @op-engineering/op-sqlite for high-performance SQLite operations
 */

import {open, OPSQLiteConnection} from '@op-engineering/op-sqlite';

let db: OPSQLiteConnection | null = null;

// Message interface
export interface OPSQLiteMessage {
  id: string;
  content: string;
  sender_id: string;
  conversation_id: string;
  is_sent: boolean;
  created_at: number;
  updated_at: number;
}

// Conversation interface
export interface OPSQLiteConversation {
  id: string;
  title: string;
  last_message: string | null;
  participant_ids: string;
  created_at: number;
  updated_at: number;
}

/**
 * Initialize the OP-SQLite database
 */
export function initOPSQLiteDatabase(): OPSQLiteConnection {
  if (db) {
    return db;
  }

  const startTime = performance.now();

  db = open({
    name: 'chatapp_opsqlite.db',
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
    CREATE INDEX IF NOT EXISTS idx_opsqlite_messages_conversation_id 
    ON messages(conversation_id)
  `);

  db.execute(`
    CREATE INDEX IF NOT EXISTS idx_opsqlite_messages_created_at 
    ON messages(created_at)
  `);

  // Compound index (most important for chat queries)
  db.execute(`
    CREATE INDEX IF NOT EXISTS idx_opsqlite_messages_conversation_created 
    ON messages(conversation_id, created_at DESC)
  `);

  const initTime = performance.now() - startTime;
  console.log(`[OP-SQLite] Database initialized in ${initTime.toFixed(2)}ms`);

  return db;
}

/**
 * Get database instance
 */
export function getOPSQLiteDatabase(): OPSQLiteConnection {
  if (!db) {
    throw new Error('OP-SQLite Database not initialized. Call initOPSQLiteDatabase() first.');
  }
  return db;
}

/**
 * Close database connection
 */
export function closeOPSQLiteDatabase(): void {
  if (db) {
    db.close();
    db = null;
  }
}

/**
 * Generate a UUID
 */
export function generateOPSQLiteId(): string {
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
 * Get messages for a conversation with pagination
 */
export function getOPSQLiteMessages(
  conversationId: string,
  limit: number = 30,
  beforeTimestamp?: number,
): {messages: OPSQLiteMessage[]; queryTime: number} {
  const database = getOPSQLiteDatabase();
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

  const messages: OPSQLiteMessage[] = [];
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
export function getOPSQLiteMessageCount(conversationId: string): number {
  const database = getOPSQLiteDatabase();
  const result = database.execute(
    'SELECT COUNT(*) as count FROM messages WHERE conversation_id = ?',
    [conversationId],
  );
  return result.rows?.item(0)?.count || 0;
}

/**
 * Insert a new message
 */
export function insertOPSQLiteMessage(
  conversationId: string,
  content: string,
  senderId: string,
): {message: OPSQLiteMessage; insertTime: number} {
  const database = getOPSQLiteDatabase();
  const startTime = performance.now();

  const id = generateOPSQLiteId();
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
export function bulkInsertOPSQLiteMessages(
  messages: Omit<OPSQLiteMessage, 'id' | 'updated_at'>[],
): {count: number; totalTime: number} {
  const database = getOPSQLiteDatabase();
  const startTime = performance.now();

  // Use transaction for better performance
  database.execute('BEGIN TRANSACTION');

  try {
    for (const msg of messages) {
      const id = generateOPSQLiteId();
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
 * Clear all messages
 */
export function clearOPSQLiteMessages(): void {
  const database = getOPSQLiteDatabase();
  database.execute('DELETE FROM messages');
}

/**
 * Create or get a conversation
 */
export function getOrCreateOPSQLiteConversation(
  id: string,
  title: string,
  participantIds: string[],
): OPSQLiteConversation {
  const database = getOPSQLiteDatabase();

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
  initOPSQLiteDatabase,
  getOPSQLiteDatabase,
  closeOPSQLiteDatabase,
  getOPSQLiteMessages,
  getOPSQLiteMessageCount,
  insertOPSQLiteMessage,
  bulkInsertOPSQLiteMessages,
  clearOPSQLiteMessages,
  getOrCreateOPSQLiteConversation,
  generateOPSQLiteId,
};
