/**
 * OP-SQLite with Zustand State Management
 * 
 * This module provides a benchmark implementation using:
 * - @op-engineering/op-sqlite for database operations
 * - Zustand for reactive state management
 * 
 * Key advantages:
 * - No polling required - state updates are immediate
 * - Selective re-renders via Zustand selectors
 * - Type-safe state management
 * - Centralized state with easy debugging
 */

// Database exports
export {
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
} from './database';

export type {OPSQLiteMessage, OPSQLiteConversation} from './database';

// Store exports
export {
  useChatStore,
  useMessages,
  useIsLoading,
  usePaginationState,
  useMetrics,
  useTotalMessageCount,
  useChatActions,
} from './store';

export type {ChatState, ChatActions, PaginationState, ChatMetrics} from './store';

// Seed exports
export {seedOPSQLiteDatabase, resetAndSeedOPSQLite} from './seed';

// Chat screen export
export {default as ChatScreenOPSQLite} from './ChatScreenOPSQLite';
