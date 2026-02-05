/**
 * Hook for paginated messages using raw SQLite
 * This is the equivalent of usePaginatedMessages but without WatermelonDB
 */

import {useState, useEffect, useCallback, useRef} from 'react';
import {InteractionManager} from 'react-native';
import {
  getMessages,
  insertMessage,
  SQLiteMessage,
  getMessageCount,
} from './database';

const INITIAL_BATCH_SIZE = 30;
const LOAD_MORE_BATCH_SIZE = 30;

// Polling interval for "reactivity" simulation (ms)
// Raw SQLite doesn't have built-in observables, so we poll
const POLL_INTERVAL = 1000;

export interface SQLitePaginationState {
  oldestTimestamp: number | null;
  hasMoreMessages: boolean;
  isLoadingMore: boolean;
}

export interface UseSQLiteMessagesResult {
  messages: SQLiteMessage[];
  paginationState: SQLitePaginationState;
  loadMoreMessages: () => void;
  sendMessage: (content: string) => void;
  isLoading: boolean;
  totalMessageCount: number;
  metrics: {
    initialQueryTime: number | null;
    lastQueryTime: number | null;
    pollCount: number;
  };
}

/**
 * Hook for loading messages with raw SQLite
 * 
 * Key differences from WatermelonDB:
 * 1. No built-in reactivity - requires polling or manual refresh
 * 2. Manual SQL query construction
 * 3. No lazy loading of model properties
 * 4. Results are plain objects, not model instances
 */
export function useSQLiteMessages(
  conversationId: string,
  enablePolling: boolean = true,
): UseSQLiteMessagesResult {
  const [messages, setMessages] = useState<SQLiteMessage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [paginationState, setPaginationState] = useState<SQLitePaginationState>({
    oldestTimestamp: null,
    hasMoreMessages: true,
    isLoadingMore: false,
  });

  // Metrics tracking
  const [metrics, setMetrics] = useState({
    initialQueryTime: null as number | null,
    lastQueryTime: null as number | null,
    pollCount: 0,
  });

  // Refs
  const mountedRef = useRef(true);
  const isLoadingMoreRef = useRef(false);
  const olderMessagesRef = useRef<SQLiteMessage[]>([]);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const newestTimestampRef = useRef<number | null>(null);

  // Load initial messages
  useEffect(() => {
    mountedRef.current = true;
    olderMessagesRef.current = [];
    newestTimestampRef.current = null;

    const loadInitial = () => {
      setIsLoading(true);

      // Wait for interactions to complete (like WatermelonDB does)
      InteractionManager.runAfterInteractions(() => {
        if (!mountedRef.current) return;

        try {
          const {messages: initialMessages, queryTime} = getMessages(
            conversationId,
            INITIAL_BATCH_SIZE,
          );

          if (!mountedRef.current) return;

          setMessages(initialMessages);
          setMetrics(prev => ({
            ...prev,
            initialQueryTime: queryTime,
            lastQueryTime: queryTime,
          }));

          if (initialMessages.length > 0) {
            const oldest = initialMessages[initialMessages.length - 1];
            const newest = initialMessages[0];
            newestTimestampRef.current = newest.created_at;

            setPaginationState({
              oldestTimestamp: oldest.created_at,
              hasMoreMessages: initialMessages.length === INITIAL_BATCH_SIZE,
              isLoadingMore: false,
            });
          } else {
            setPaginationState(prev => ({...prev, hasMoreMessages: false}));
          }

          // Get total count
          const count = getMessageCount(conversationId);
          if (mountedRef.current) {
            setTotalCount(count);
          }

          setIsLoading(false);
        } catch (error) {
          console.error('[SQLite] Error loading messages:', error);
          setIsLoading(false);
        }
      });
    };

    loadInitial();

    return () => {
      mountedRef.current = false;
    };
  }, [conversationId]);

  // Polling for new messages (simulating reactivity)
  useEffect(() => {
    if (!enablePolling || isLoading) return;

    const pollForNewMessages = () => {
      if (!mountedRef.current || !newestTimestampRef.current) return;

      try {
        // Query for messages newer than our newest
        const {messages: newMessages, queryTime} = getMessages(
          conversationId,
          50, // Get up to 50 new messages
        );

        if (!mountedRef.current) return;

        // Check if there are truly new messages
        const newerMessages = newMessages.filter(
          m => m.created_at > (newestTimestampRef.current || 0),
        );

        if (newerMessages.length > 0) {
          newestTimestampRef.current = newerMessages[0].created_at;

          setMessages(prev => {
            // Merge new messages with existing
            const existingIds = new Set(prev.map(m => m.id));
            const uniqueNew = newerMessages.filter(m => !existingIds.has(m.id));
            return [...uniqueNew, ...prev];
          });

          // Update count
          const count = getMessageCount(conversationId);
          if (mountedRef.current) {
            setTotalCount(count);
          }
        }

        setMetrics(prev => ({
          ...prev,
          lastQueryTime: queryTime,
          pollCount: prev.pollCount + 1,
        }));
      } catch (error) {
        console.error('[SQLite] Polling error:', error);
      }
    };

    pollIntervalRef.current = setInterval(pollForNewMessages, POLL_INTERVAL);

    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
    };
  }, [conversationId, enablePolling, isLoading]);

  // Load more older messages
  const loadMoreMessages = useCallback(() => {
    if (
      isLoadingMoreRef.current ||
      !paginationState.hasMoreMessages ||
      paginationState.oldestTimestamp === null
    ) {
      return;
    }

    isLoadingMoreRef.current = true;
    setPaginationState(prev => ({...prev, isLoadingMore: true}));

    try {
      const {messages: olderBatch, queryTime} = getMessages(
        conversationId,
        LOAD_MORE_BATCH_SIZE,
        paginationState.oldestTimestamp,
      );

      if (!mountedRef.current) return;

      setMetrics(prev => ({...prev, lastQueryTime: queryTime}));

      if (olderBatch.length > 0) {
        olderMessagesRef.current = [...olderMessagesRef.current, ...olderBatch];
        const newOldest = olderBatch[olderBatch.length - 1];

        setMessages(prev => {
          const existingIds = new Set(prev.map(m => m.id));
          const unique = olderBatch.filter(m => !existingIds.has(m.id));
          return [...prev, ...unique];
        });

        setPaginationState({
          oldestTimestamp: newOldest.created_at,
          hasMoreMessages: olderBatch.length === LOAD_MORE_BATCH_SIZE,
          isLoadingMore: false,
        });
      } else {
        setPaginationState(prev => ({
          ...prev,
          hasMoreMessages: false,
          isLoadingMore: false,
        }));
      }
    } catch (error) {
      console.error('[SQLite] Error loading more messages:', error);
      setPaginationState(prev => ({...prev, isLoadingMore: false}));
    } finally {
      isLoadingMoreRef.current = false;
    }
  }, [conversationId, paginationState.hasMoreMessages, paginationState.oldestTimestamp]);

  // Send a new message
  const sendMessage = useCallback(
    (content: string) => {
      try {
        const {message: newMessage} = insertMessage(
          conversationId,
          content,
          'user1',
        );

        // Manually add to state (no automatic reactivity)
        setMessages(prev => [newMessage, ...prev]);
        newestTimestampRef.current = newMessage.created_at;
        setTotalCount(prev => prev + 1);
      } catch (error) {
        console.error('[SQLite] Error sending message:', error);
        throw error;
      }
    },
    [conversationId],
  );

  return {
    messages,
    paginationState,
    loadMoreMessages,
    sendMessage,
    isLoading,
    totalMessageCount: totalCount,
    metrics,
  };
}

export default useSQLiteMessages;
