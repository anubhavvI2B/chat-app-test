import {useState, useEffect, useCallback, useRef, useMemo} from 'react';
import {InteractionManager} from 'react-native';
import {Q} from '@nozbe/watermelondb';
import {Subscription} from 'rxjs';
import database from '../index';
import Message from '../models/Message';

// Pagination constants - optimized batch sizes
export const INITIAL_BATCH_SIZE = 30; // Reduced for faster initial load
export const LOAD_MORE_BATCH_SIZE = 30;

export interface PaginationState {
  oldestTimestamp: number | null;
  hasMoreMessages: boolean;
  isLoadingMore: boolean;
}

export interface UsePaginatedMessagesResult {
  messages: Message[];
  paginationState: PaginationState;
  loadMoreMessages: () => Promise<void>;
  isLoading: boolean;
  totalMessageCount: number;
}

/**
 * Optimized hook for cursor-based paginated messages with reactive updates.
 *
 * Key optimizations:
 * 1. Uses observeWithColumns() - only re-emits when specific columns change
 * 2. Proper cleanup to prevent memory leaks
 * 3. Refs for stable callbacks - prevents unnecessary re-renders
 * 4. Deferred subscription with InteractionManager
 * 5. Efficient deduplication with Set
 *
 * @param conversationId - The conversation to load messages for
 * @param onInitialLoad - Optional callback when initial load completes
 */
export function usePaginatedMessages(
  conversationId: string,
  onInitialLoad?: (stats: {subscribeTime: number; messageCount: number}) => void,
): UsePaginatedMessagesResult {
  // State
  const [recentMessages, setRecentMessages] = useState<Message[]>([]);
  const [olderMessages, setOlderMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [paginationState, setPaginationState] = useState<PaginationState>({
    oldestTimestamp: null,
    hasMoreMessages: true,
    isLoadingMore: false,
  });

  // Refs for cleanup and preventing memory leaks
  const subscriptionRef = useRef<Subscription | null>(null);
  const mountedRef = useRef(true);
  const subscribeStartTimeRef = useRef<number>(0);
  const isLoadingMoreRef = useRef(false);

  // Store callback in ref to avoid re-running effect when it changes
  const onInitialLoadRef = useRef(onInitialLoad);
  onInitialLoadRef.current = onInitialLoad;

  // Main subscription effect - uses observeWithColumns for efficiency
  useEffect(() => {
    // Reset mounted flag
    mountedRef.current = true;

    // Reset state for new conversation
    setRecentMessages([]);
    setOlderMessages([]);
    setIsLoading(true);
    setPaginationState({
      oldestTimestamp: null,
      hasMoreMessages: true,
      isLoadingMore: false,
    });

    // Defer subscription until after navigation animations complete
    const interactionTask = InteractionManager.runAfterInteractions(() => {
      if (!mountedRef.current) return;

      // Clean up any existing subscription before creating new one
      subscriptionRef.current?.unsubscribe();

      subscribeStartTimeRef.current = Date.now();

      // Use observeWithColumns for more efficient reactivity
      // Only re-emits when content or is_sent changes, not on every DB change
      subscriptionRef.current = database
        .get<Message>('messages')
        .query(
          Q.where('conversation_id', conversationId),
          Q.sortBy('created_at', Q.desc),
          Q.take(INITIAL_BATCH_SIZE),
        )
        .observeWithColumns(['content', 'is_sent'])
        .subscribe({
          next: messages => {
            if (!mountedRef.current) return;

            setRecentMessages(messages);
            setIsLoading(false);

            // Update pagination cursor
            if (messages.length > 0) {
              const oldestMessage = messages[messages.length - 1];
              setPaginationState(prev => ({
                ...prev,
                oldestTimestamp: oldestMessage.createdAt.getTime(),
                hasMoreMessages: messages.length === INITIAL_BATCH_SIZE,
              }));
            } else {
              setPaginationState(prev => ({
                ...prev,
                hasMoreMessages: false,
              }));
            }

            // Notify initial load complete
            const subscribeTime = Date.now() - subscribeStartTimeRef.current;
            onInitialLoadRef.current?.({
              subscribeTime,
              messageCount: messages.length,
            });
          },
          error: error => {
            if (!mountedRef.current) return;
            console.error('❌ [usePaginatedMessages] Subscription error:', error);
            setIsLoading(false);
          },
        });
    });

    // Cleanup function - prevents memory leaks
    return () => {
      mountedRef.current = false;

      // Cancel InteractionManager task
      interactionTask.cancel();

      // Unsubscribe from observable
      if (subscriptionRef.current) {
        subscriptionRef.current.unsubscribe();
        subscriptionRef.current = null;
      }
    };
  }, [conversationId]);

  // Store pagination state in ref for stable loadMore callback
  const paginationStateRef = useRef(paginationState);
  paginationStateRef.current = paginationState;

  // Load more older messages - uses fetch() (one-time, no subscription overhead)
  const loadMoreMessages = useCallback(async () => {
    const state = paginationStateRef.current;

    // Prevent duplicate requests
    if (isLoadingMoreRef.current || !state.hasMoreMessages || state.oldestTimestamp === null) {
      return;
    }

    isLoadingMoreRef.current = true;
    setPaginationState(prev => ({...prev, isLoadingMore: true}));

    try {
      // Use fetch() for older messages - no need for reactivity on historical data
      const olderBatch = await database
        .get<Message>('messages')
        .query(
          Q.where('conversation_id', conversationId),
          Q.where('created_at', Q.lt(state.oldestTimestamp)),
          Q.sortBy('created_at', Q.desc),
          Q.take(LOAD_MORE_BATCH_SIZE),
        )
        .fetch();

      if (!mountedRef.current) return;

      if (olderBatch.length > 0) {
        const newOldestMessage = olderBatch[olderBatch.length - 1];

        setOlderMessages(prev => [...prev, ...olderBatch]);
        setPaginationState(prev => ({
          ...prev,
          oldestTimestamp: newOldestMessage.createdAt.getTime(),
          hasMoreMessages: olderBatch.length === LOAD_MORE_BATCH_SIZE,
          isLoadingMore: false,
        }));
      } else {
        setPaginationState(prev => ({
          ...prev,
          hasMoreMessages: false,
          isLoadingMore: false,
        }));
      }
    } catch (error) {
      console.error('❌ [Pagination] Error loading more messages:', error);
      if (mountedRef.current) {
        setPaginationState(prev => ({...prev, isLoadingMore: false}));
      }
    } finally {
      isLoadingMoreRef.current = false;
    }
  }, [conversationId]);

  // Efficient message merge with deduplication
  // Uses useMemo to avoid recalculation on every render
  const messages = useMemo(() => {
    // Fast path: no older messages
    if (olderMessages.length === 0) {
      return recentMessages;
    }

    // Fast path: no recent messages
    if (recentMessages.length === 0) {
      return olderMessages;
    }

    // Build Set for O(1) lookup during deduplication
    const recentIds = new Set(recentMessages.map(m => m.id));

    // Filter duplicates from older messages
    const uniqueOlderMessages = olderMessages.filter(m => !recentIds.has(m.id));

    // Direct concatenation since:
    // - recentMessages are sorted desc by created_at
    // - olderMessages are sorted desc by created_at
    // - olderMessages have created_at < all recentMessages (by cursor design)
    return [...recentMessages, ...uniqueOlderMessages];
  }, [recentMessages, olderMessages]);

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
