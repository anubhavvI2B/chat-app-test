/**
 * Zustand Store for OP-SQLite Chat Messages
 * 
 * This store provides reactive state management for SQLite data.
 * Key advantages over polling:
 * - Immediate UI updates on state changes
 * - Selective subscriptions (only re-render affected components)
 * - Centralized state management
 * - No polling overhead - updates are event-driven
 */

import {create} from 'zustand';
import {subscribeWithSelector} from 'zustand/middleware';
import {
  OPSQLiteMessage,
  getOPSQLiteMessages,
  getOPSQLiteMessageCount,
  insertOPSQLiteMessage,
} from './database';

const INITIAL_BATCH_SIZE = 30;
const LOAD_MORE_BATCH_SIZE = 30;

export interface PaginationState {
  oldestTimestamp: number | null;
  hasMoreMessages: boolean;
  isLoadingMore: boolean;
}

export interface ChatMetrics {
  initialQueryTime: number | null;
  lastQueryTime: number | null;
  totalInsertTime: number;
  insertCount: number;
}

export interface ChatState {
  // Data
  messages: OPSQLiteMessage[];
  totalMessageCount: number;
  
  // Loading states
  isLoading: boolean;
  paginationState: PaginationState;
  
  // Metrics
  metrics: ChatMetrics;
  
  // Current conversation
  conversationId: string | null;
}

export interface ChatActions {
  // Initialize and load messages for a conversation
  initializeChat: (conversationId: string) => void;
  
  // Load more older messages
  loadMoreMessages: () => void;
  
  // Send a new message
  sendMessage: (content: string) => void;
  
  // Clear store state
  resetStore: () => void;
  
  // Get average insert time
  getAverageInsertTime: () => number;
}

const initialState: ChatState = {
  messages: [],
  totalMessageCount: 0,
  isLoading: true,
  paginationState: {
    oldestTimestamp: null,
    hasMoreMessages: true,
    isLoadingMore: false,
  },
  metrics: {
    initialQueryTime: null,
    lastQueryTime: null,
    totalInsertTime: 0,
    insertCount: 0,
  },
  conversationId: null,
};

/**
 * Zustand store for chat messages with OP-SQLite backend
 * 
 * Uses subscribeWithSelector middleware to allow components
 * to subscribe to specific slices of state for optimal performance.
 */
export const useChatStore = create<ChatState & ChatActions>()(
  subscribeWithSelector((set, get) => ({
    ...initialState,

    /**
     * Initialize chat and load initial messages
     * This is called when entering a conversation
     */
    initializeChat: (conversationId: string) => {
      const currentConversationId = get().conversationId;
      
      // If same conversation, don't reload
      if (currentConversationId === conversationId && get().messages.length > 0) {
        return;
      }

      set({
        isLoading: true,
        conversationId,
        messages: [],
        paginationState: {
          oldestTimestamp: null,
          hasMoreMessages: true,
          isLoadingMore: false,
        },
      });

      try {
        const {messages, queryTime} = getOPSQLiteMessages(conversationId, INITIAL_BATCH_SIZE);
        const totalCount = getOPSQLiteMessageCount(conversationId);

        const oldestTimestamp = messages.length > 0 
          ? messages[messages.length - 1].created_at 
          : null;

        set({
          messages,
          totalMessageCount: totalCount,
          isLoading: false,
          paginationState: {
            oldestTimestamp,
            hasMoreMessages: messages.length === INITIAL_BATCH_SIZE,
            isLoadingMore: false,
          },
          metrics: {
            ...get().metrics,
            initialQueryTime: queryTime,
            lastQueryTime: queryTime,
          },
        });

        console.log(`[Zustand Store] Loaded ${messages.length} messages in ${queryTime.toFixed(2)}ms`);
      } catch (error) {
        console.error('[Zustand Store] Error loading messages:', error);
        set({isLoading: false});
      }
    },

    /**
     * Load more older messages for pagination
     */
    loadMoreMessages: () => {
      const state = get();
      
      if (
        state.paginationState.isLoadingMore ||
        !state.paginationState.hasMoreMessages ||
        !state.paginationState.oldestTimestamp ||
        !state.conversationId
      ) {
        return;
      }

      set(prev => ({
        paginationState: {...prev.paginationState, isLoadingMore: true},
      }));

      try {
        const {messages: olderMessages, queryTime} = getOPSQLiteMessages(
          state.conversationId,
          LOAD_MORE_BATCH_SIZE,
          state.paginationState.oldestTimestamp,
        );

        if (olderMessages.length > 0) {
          const existingIds = new Set(state.messages.map(m => m.id));
          const uniqueOlder = olderMessages.filter(m => !existingIds.has(m.id));
          const newOldest = olderMessages[olderMessages.length - 1];

          set(prev => ({
            messages: [...prev.messages, ...uniqueOlder],
            paginationState: {
              oldestTimestamp: newOldest.created_at,
              hasMoreMessages: olderMessages.length === LOAD_MORE_BATCH_SIZE,
              isLoadingMore: false,
            },
            metrics: {...prev.metrics, lastQueryTime: queryTime},
          }));
        } else {
          set(prev => ({
            paginationState: {
              ...prev.paginationState,
              hasMoreMessages: false,
              isLoadingMore: false,
            },
          }));
        }
      } catch (error) {
        console.error('[Zustand Store] Error loading more messages:', error);
        set(prev => ({
          paginationState: {...prev.paginationState, isLoadingMore: false},
        }));
      }
    },

    /**
     * Send a new message
     * Updates state immediately for instant UI feedback
     */
    sendMessage: (content: string) => {
      const state = get();
      if (!state.conversationId) {
        console.error('[Zustand Store] Cannot send message: no conversation selected');
        return;
      }

      try {
        const {message, insertTime} = insertOPSQLiteMessage(
          state.conversationId,
          content,
          'user1',
        );

        // Immediately update state - no polling needed!
        set(prev => ({
          messages: [message, ...prev.messages],
          totalMessageCount: prev.totalMessageCount + 1,
          metrics: {
            ...prev.metrics,
            totalInsertTime: prev.metrics.totalInsertTime + insertTime,
            insertCount: prev.metrics.insertCount + 1,
          },
        }));

        console.log(`[Zustand Store] Message sent in ${insertTime.toFixed(2)}ms`);
      } catch (error) {
        console.error('[Zustand Store] Error sending message:', error);
        throw error;
      }
    },

    /**
     * Reset store to initial state
     */
    resetStore: () => {
      set(initialState);
    },

    /**
     * Get average insert time
     */
    getAverageInsertTime: () => {
      const {totalInsertTime, insertCount} = get().metrics;
      return insertCount > 0 ? totalInsertTime / insertCount : 0;
    },
  })),
);

// ============================================
// Selector hooks for optimized re-renders
// ============================================

/**
 * Select just the messages array
 * Components using this only re-render when messages change
 */
export const useMessages = () => useChatStore(state => state.messages);

/**
 * Select loading state
 */
export const useIsLoading = () => useChatStore(state => state.isLoading);

/**
 * Select pagination state
 */
export const usePaginationState = () => useChatStore(state => state.paginationState);

/**
 * Select metrics
 */
export const useMetrics = () => useChatStore(state => state.metrics);

/**
 * Select total message count
 */
export const useTotalMessageCount = () => useChatStore(state => state.totalMessageCount);

/**
 * Select actions (never changes, so safe for dependency arrays)
 */
export const useChatActions = () => useChatStore(state => ({
  initializeChat: state.initializeChat,
  loadMoreMessages: state.loadMoreMessages,
  sendMessage: state.sendMessage,
  resetStore: state.resetStore,
  getAverageInsertTime: state.getAverageInsertTime,
}));

export default useChatStore;
