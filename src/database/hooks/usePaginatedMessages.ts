import {useState, useEffect, useCallback, useRef, useMemo} from 'react';
import {Q} from '@nozbe/watermelondb';
import database from '../index';
import Message from '../models/Message';

// Pagination constants
export const INITIAL_BATCH_SIZE = 500;
export const LOAD_MORE_BATCH_SIZE = 250;

export interface PaginationState {
  oldestTimestamp: number | null;
  hasMoreMessages: boolean;
  isLoadingMore: boolean;
  olderMessages: Message[];
}

export interface UsePaginatedMessagesResult {
  messages: Message[];
  paginationState: PaginationState;
  loadMoreMessages: () => Promise<void>;
  isLoading: boolean;
  totalMessageCount: number;
}

/**
 * Custom hook for cursor-based paginated messages with reactive updates.
 * 
 * This hook combines:
 * 1. Reactive observable for the latest messages (new messages appear instantly)
 * 2. Cursor-based pagination for loading older messages
 * 3. Deduplication when combining batches
 * 
 * @param conversationId - The conversation to load messages for
 * @param onInitialLoad - Optional callback when initial load completes
 */
export function usePaginatedMessages(
  conversationId: string,
  onInitialLoad?: (stats: {subscribeTime: number; messageCount: number}) => void,
): UsePaginatedMessagesResult {
  // Reactive messages from observable (limited to initial batch)
  const [reactiveMessages, setReactiveMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Pagination state
  const [paginationState, setPaginationState] = useState<PaginationState>({
    oldestTimestamp: null,
    hasMoreMessages: true,
    isLoadingMore: false,
    olderMessages: [],
  });

  // Refs for tracking
  const subscribeStartTime = useRef<number>(0);
  const hasReceivedFirstData = useRef(false);
  const isLoadingMoreRef = useRef(false);

  // Subscribe to the most recent messages reactively
  // This ensures new incoming messages appear instantly
  useEffect(() => {
    subscribeStartTime.current = performance.now();
    hasReceivedFirstData.current = false;
    setIsLoading(true);

    // Reset pagination state when conversation changes
    setPaginationState({
      oldestTimestamp: null,
      hasMoreMessages: true,
      isLoadingMore: false,
      olderMessages: [],
    });

    console.log(`🔄 [Pagination] Starting observable subscription for conversation: ${conversationId}`);

    const subscription = database
      .get<Message>('messages')
      .query(
        Q.where('conversation_id', conversationId),
        Q.sortBy('created_at', Q.desc),
        Q.take(INITIAL_BATCH_SIZE),
      )
      .observe()
      .subscribe(newMessages => {
        const now = performance.now();

        if (!hasReceivedFirstData.current) {
          const subscribeTime = now - subscribeStartTime.current;
          console.log(`✅ [Pagination] Initial ${newMessages.length} messages loaded in ${subscribeTime.toFixed(2)}ms`);

          hasReceivedFirstData.current = true;
          setIsLoading(false);

          // Set initial cursor to oldest message timestamp
          if (newMessages.length > 0) {
            const oldestMessage = newMessages[newMessages.length - 1];
            setPaginationState(prev => ({
              ...prev,
              oldestTimestamp: oldestMessage.createdAt.getTime(),
              hasMoreMessages: newMessages.length === INITIAL_BATCH_SIZE,
            }));
          } else {
            setPaginationState(prev => ({
              ...prev,
              hasMoreMessages: false,
            }));
          }

          onInitialLoad?.({subscribeTime, messageCount: newMessages.length});
        }

        setReactiveMessages(newMessages);
      });

    return () => {
      console.log('🛑 [Pagination] Unsubscribing from observable');
      subscription.unsubscribe();
    };
  }, [conversationId, onInitialLoad]);

  // Load more older messages using cursor-based pagination
  const loadMoreMessages = useCallback(async () => {
    // Prevent duplicate requests
    if (isLoadingMoreRef.current || !paginationState.hasMoreMessages || paginationState.oldestTimestamp === null) {
      return;
    }

    isLoadingMoreRef.current = true;
    setPaginationState(prev => ({...prev, isLoadingMore: true}));

    console.log(`📜 [Pagination] Loading ${LOAD_MORE_BATCH_SIZE} more messages older than ${new Date(paginationState.oldestTimestamp).toISOString()}`);

    try {
      // Fetch older messages using cursor (created_at < oldestTimestamp)
      const olderBatch = await database
        .get<Message>('messages')
        .query(
          Q.where('conversation_id', conversationId),
          Q.where('created_at', Q.lt(paginationState.oldestTimestamp)),
          Q.sortBy('created_at', Q.desc),
          Q.take(LOAD_MORE_BATCH_SIZE),
        )
        .fetch();

      console.log(`✅ [Pagination] Loaded ${olderBatch.length} older messages`);

      if (olderBatch.length > 0) {
        const newOldestMessage = olderBatch[olderBatch.length - 1];
        
        setPaginationState(prev => ({
          ...prev,
          oldestTimestamp: newOldestMessage.createdAt.getTime(),
          hasMoreMessages: olderBatch.length === LOAD_MORE_BATCH_SIZE,
          isLoadingMore: false,
          olderMessages: [...prev.olderMessages, ...olderBatch],
        }));
      } else {
        // No more messages to load
        setPaginationState(prev => ({
          ...prev,
          hasMoreMessages: false,
          isLoadingMore: false,
        }));
        console.log('📭 [Pagination] Reached beginning of conversation');
      }
    } catch (error) {
      console.error('❌ [Pagination] Error loading more messages:', error);
      setPaginationState(prev => ({...prev, isLoadingMore: false}));
    } finally {
      isLoadingMoreRef.current = false;
    }
  }, [conversationId, paginationState.hasMoreMessages, paginationState.oldestTimestamp]);

  // Combine reactive messages with older paginated messages
  // and deduplicate by message ID
  const messages = useMemo(() => {
    const messageMap = new Map<string, Message>();

    // Add reactive messages first (these are the most recent)
    for (const msg of reactiveMessages) {
      messageMap.set(msg.id, msg);
    }

    // Add older paginated messages (avoid duplicates)
    for (const msg of paginationState.olderMessages) {
      if (!messageMap.has(msg.id)) {
        messageMap.set(msg.id, msg);
      }
    }

    // Convert to array and sort by created_at descending
    const combined = Array.from(messageMap.values());
    combined.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    return combined;
  }, [reactiveMessages, paginationState.olderMessages]);

  const totalMessageCount = messages.length;

  return {
    messages,
    paginationState,
    loadMoreMessages,
    isLoading,
    totalMessageCount,
  };
}

export default usePaginatedMessages;
