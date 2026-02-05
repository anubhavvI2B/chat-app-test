import React, {useState, useRef, useEffect, useCallback, memo, useMemo} from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
  TouchableWithoutFeedback,
  ActivityIndicator,
} from 'react-native';
import {FlashList, FlashListRef} from '@shopify/flash-list';
import {SafeAreaView} from 'react-native-safe-area-context';

import {styles} from './ChatScreenGroup.styles';
import database from '../index';
import Message from '../models/Message';
import {usePaginatedMessages} from '../hooks';

// Constants
const CURRENT_USER_ID = 'user1';

// Sender colors for group chat
const SENDER_COLORS: {[key: string]: string} = {
  user1: '#25D366', // Green (current user)
  user2: '#53BDEB', // Blue
  user3: '#FF6B6B', // Red
  user4: '#FFD93D', // Yellow
  user5: '#C9B1FF', // Purple
};

// Sender names mapping
const SENDER_NAMES: {[key: string]: string} = {
  user1: 'You',
  user2: 'Alice',
  user3: 'Bob',
  user4: 'Charlie',
  user5: 'Diana',
};

// ============================================
// Helper functions (outside component to avoid recreation)
// ============================================

const formatTime = (date: Date): string => {
  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

const formatDate = (date: Date): string => {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  if (date.toDateString() === today.toDateString()) {
    return 'Today';
  } else if (date.toDateString() === yesterday.toDateString()) {
    return 'Yesterday';
  }
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

const getSenderName = (senderId: string): string => {
  return SENDER_NAMES[senderId] || senderId;
};

const getSenderColor = (senderId: string): string => {
  return SENDER_COLORS[senderId] || '#8696A0';
};

// ============================================
// Memoized Message Item Component for Group Chat
// Uses primitive props for better memoization
// ============================================

interface GroupMessageItemProps {
  id: string;
  content: string;
  senderId: string;
  createdAt: number;
  isSent: boolean;
  isMe: boolean;
  showDateSeparator: boolean;
}

const GroupMessageItem = memo(
  ({content, senderId, createdAt, isSent, isMe, showDateSeparator}: GroupMessageItemProps) => {
    const date = useMemo(() => new Date(createdAt), [createdAt]);
    const senderColor = getSenderColor(senderId);

    return (
      <View>
        {showDateSeparator && (
          <View style={styles.dateSeparator}>
            <Text style={styles.dateSeparatorText}>{formatDate(date)}</Text>
          </View>
        )}
        <View
          style={[
            styles.messageContainer,
            isMe ? styles.myMessageContainer : styles.theirMessageContainer,
          ]}>
          <View
            style={[
              styles.messageBubble,
              isMe ? styles.myMessageBubble : styles.theirMessageBubble,
            ]}>
            {/* Show sender name for other users in group */}
            {!isMe && (
              <Text style={[styles.senderName, {color: senderColor}]}>
                {getSenderName(senderId)}
              </Text>
            )}
            <Text
              style={[
                styles.messageText,
                isMe ? styles.myMessageText : styles.theirMessageText,
              ]}>
              {content}
            </Text>
            <View style={styles.messageFooter}>
              <Text
                style={[styles.timeText, isMe ? styles.myTimeText : styles.theirTimeText]}>
                {formatTime(date)}
              </Text>
              {isMe && (
                <Text style={styles.checkmarks}>{isSent ? '✓✓' : '✓'}</Text>
              )}
            </View>
          </View>
        </View>
      </View>
    );
  },
  // Custom comparison - only re-render if these specific props change
  (prevProps, nextProps) => {
    return (
      prevProps.id === nextProps.id &&
      prevProps.content === nextProps.content &&
      prevProps.senderId === nextProps.senderId &&
      prevProps.createdAt === nextProps.createdAt &&
      prevProps.isSent === nextProps.isSent &&
      prevProps.isMe === nextProps.isMe &&
      prevProps.showDateSeparator === nextProps.showDateSeparator
    );
  },
);

GroupMessageItem.displayName = 'GroupMessageItem';

// Performance tracking interface
interface PerformanceStats {
  subscribeTime: number | null;
  firstRenderTime: number | null;
  messageCount: number;
  isLoading: boolean;
}

// Props interface
interface ChatScreenGroupProps {
  conversationId: string;
  title?: string;
  participantCount?: number;
  onBack?: () => void;
}

const ChatScreenGroup = ({
  conversationId,
  title = 'Group Chat',
  participantCount = 0,
  onBack,
}: ChatScreenGroupProps) => {
  const [inputText, setInputText] = useState('');
  const flashListRef = useRef<FlashListRef<Message>>(null);
  const renderStartTime = useRef<number>(0);
  const hasLoggedFirstRender = useRef(false);

  // Performance stats
  const [perfStats, setPerfStats] = useState<PerformanceStats>({
    subscribeTime: null,
    firstRenderTime: null,
    messageCount: 0,
    isLoading: true,
  });

  // Callback for when initial messages are loaded
  const handleInitialLoad = useCallback(
    (stats: {subscribeTime: number; messageCount: number}) => {
      setPerfStats(prev => ({
        ...prev,
        subscribeTime: stats.subscribeTime,
        messageCount: stats.messageCount,
        isLoading: false,
      }));
    },
    [],
  );

  // Use paginated messages hook with cursor-based pagination
  const {
    messages,
    paginationState,
    loadMoreMessages,
    isLoading,
    totalMessageCount,
  } = usePaginatedMessages(conversationId, handleInitialLoad);

  // FlashList v2: Reverse messages for chat (newest at bottom)
  const reversedMessages = useMemo(() => {
    return [...messages].reverse();
  }, [messages]);

  // Store refs for stable callbacks
  const paginationStateRef = useRef(paginationState);
  paginationStateRef.current = paginationState;
  const loadMoreMessagesRef = useRef(loadMoreMessages);
  loadMoreMessagesRef.current = loadMoreMessages;

  // FlashList v2: Use onStartReached for loading older messages
  const handleStartReached = useCallback(() => {
    const state = paginationStateRef.current;
    if (!state.isLoadingMore && state.hasMoreMessages) {
      loadMoreMessagesRef.current();
    }
  }, []);

  // Update message count in perf stats when messages change
  useEffect(() => {
    setPerfStats(prev => ({...prev, messageCount: totalMessageCount}));
  }, [totalMessageCount]);

  // Track first render time after messages load
  useEffect(() => {
    if (messages.length > 0 && !hasLoggedFirstRender.current) {
      renderStartTime.current = Date.now();
    }
  }, [messages.length]);

  // This runs after the FlashList has rendered
  const onListLayout = useCallback(() => {
    if (
      messages.length > 0 &&
      !hasLoggedFirstRender.current &&
      renderStartTime.current > 0
    ) {
      const renderTime = Date.now() - renderStartTime.current;
      hasLoggedFirstRender.current = true;
      setPerfStats(prev => ({...prev, firstRenderTime: renderTime}));
    }
  }, [messages.length]);

  // Pre-compute date separator flags
  const dateSeparatorIds = useMemo(() => {
    const ids = new Set<string>();
    let lastDateStr = '';

    for (let i = 0; i < reversedMessages.length; i++) {
      const msg = reversedMessages[i];
      const dateStr = msg.createdAt.toDateString();

      if (dateStr !== lastDateStr) {
        ids.add(msg.id);
        lastDateStr = dateStr;
      }
    }
    return ids;
  }, [reversedMessages]);

  // Store in ref for stable renderItem callback
  const dateSeparatorIdsRef = useRef(dateSeparatorIds);
  dateSeparatorIdsRef.current = dateSeparatorIds;

  const renderMessage = useCallback(({item}: {item: Message}) => {
    const isMe = item.senderId === CURRENT_USER_ID;
    const showDateSeparator = dateSeparatorIdsRef.current.has(item.id);

    return (
      <GroupMessageItem
        id={item.id}
        content={item.content}
        senderId={item.senderId}
        createdAt={item.createdAt.getTime()}
        isSent={item.isSent}
        isMe={isMe}
        showDateSeparator={showDateSeparator}
      />
    );
  }, []);

  // Memoized header component (older messages at top)
  const ListHeaderComponent = useMemo(() => {
    if (paginationState.isLoadingMore) {
      return (
        <View style={styles.loadingMoreContainer}>
          <ActivityIndicator size="small" color="#25D366" />
          <Text style={styles.loadingMoreText}>Loading older messages...</Text>
        </View>
      );
    }

    if (!paginationState.hasMoreMessages && messages.length > 0) {
      return (
        <View style={styles.endOfMessages}>
          <Text style={styles.endOfMessagesText}>Beginning of conversation</Text>
        </View>
      );
    }

    return null;
  }, [paginationState.isLoadingMore, paginationState.hasMoreMessages, messages.length]);

  // Stable key extractor
  const keyExtractor = useCallback((item: Message) => item.id, []);

  // Send message handler
  const handleSend = useCallback(async () => {
    if (!inputText.trim()) return;

    const messageContent = inputText.trim();
    setInputText('');

    try {
      await database.write(async () => {
        await database.get<Message>('messages').create(msg => {
          msg.content = messageContent;
          msg.senderId = CURRENT_USER_ID;
          msg.conversationId = conversationId;
          msg.isSent = true;
        });
      });

      // Scroll to bottom after sending
      setTimeout(() => {
        flashListRef.current?.scrollToEnd({animated: true});
      }, 100);
    } catch (error) {
      console.error('❌ Failed to save message:', error);
      setInputText(messageContent);
    }
  }, [inputText, conversationId]);

  // Format performance numbers
  const formatMs = (ms: number | null) => {
    if (ms === null) return '-';
    if (ms < 1000) return `${ms.toFixed(0)}ms`;
    return `${(ms / 1000).toFixed(2)}s`;
  };

  const formatCount = (count: number) => {
    if (count >= 1000) return `${(count / 1000).toFixed(1)}k`;
    return count.toString();
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={onBack}>
          <Text style={styles.backButtonText}>←</Text>
        </TouchableOpacity>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{title.substring(0, 2).toUpperCase()}</Text>
        </View>
        <View style={styles.headerInfo}>
          <Text style={styles.headerTitle}>{title}</Text>
          <Text style={styles.headerSubtitle}>
            {participantCount} participants
          </Text>
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity style={styles.headerIcon}>
            <Text style={styles.headerIconText}>📹</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.headerIcon}>
            <Text style={styles.headerIconText}>📞</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.headerIcon}>
            <Text style={styles.headerIconText}>⋮</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Performance Stats Bar */}
      <View style={styles.performanceStats}>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{formatCount(perfStats.messageCount)}</Text>
          <Text style={styles.statLabel}>Messages</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{formatMs(perfStats.subscribeTime)}</Text>
          <Text style={styles.statLabel}>Subscribe</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{formatMs(perfStats.firstRenderTime)}</Text>
          <Text style={styles.statLabel}>First Render</Text>
        </View>
      </View>

      {/* Stats bar */}
      <View style={styles.statsBar}>
        <Text style={styles.statsText}>
          {isLoading
            ? 'Loading messages via observable...'
            : `${totalMessageCount.toLocaleString()} messages loaded${paginationState.hasMoreMessages ? ' (scroll up for more)' : ' (all loaded)'}`}
        </Text>
      </View>

      {/* Loading state */}
      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#25D366" />
          <Text style={styles.loadingText}>Loading messages...</Text>
        </View>
      ) : (
        /* Messages */
        <KeyboardAvoidingView
          style={styles.chatContainer}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}>
          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <View style={{flex: 1}}>
              <FlashList
                ref={flashListRef}
                data={reversedMessages}
                renderItem={renderMessage}
                keyExtractor={keyExtractor}
                ListHeaderComponent={ListHeaderComponent}
                contentContainerStyle={styles.messagesList}
                showsVerticalScrollIndicator={false}
                onLayout={onListLayout}
                // FlashList v2: Load older messages when reaching the start
                onStartReached={handleStartReached}
                onStartReachedThreshold={0.2}
                keyboardShouldPersistTaps="handled"
                // Maintain scroll position for chat
                maintainVisibleContentPosition={{
                  autoscrollToTopThreshold: 100,
                }}
                // Extra data for re-render triggers
                extraData={dateSeparatorIds}
              />

              {/* Input bar */}
              <View style={styles.inputContainer}>
                <TouchableOpacity style={styles.attachButton}>
                  <Text style={styles.attachButtonText}>📎</Text>
                </TouchableOpacity>
                <View style={styles.inputWrapper}>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Type a message"
                    placeholderTextColor="#8696A0"
                    value={inputText}
                    onChangeText={setInputText}
                    multiline
                  />
                  <TouchableOpacity style={styles.emojiButton}>
                    <Text style={styles.emojiButtonText}>😊</Text>
                  </TouchableOpacity>
                </View>
                <TouchableOpacity
                  style={[
                    styles.sendButton,
                    inputText.trim() ? styles.sendButtonActive : null,
                  ]}
                  onPress={handleSend}>
                  <Text style={styles.sendButtonText}>
                    {inputText.trim() ? '➤' : '🎤'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
};

export default ChatScreenGroup;
