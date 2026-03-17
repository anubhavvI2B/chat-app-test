/**
 * Chat Screen using OP-SQLite with Zustand State Management
 * 
 * Key differences from polling-based approach:
 * - Uses Zustand store for reactive state
 * - No polling - instant UI updates
 * - Selective re-renders via selector hooks
 */

import React, {useState, useRef, useCallback, memo, useMemo, useEffect} from 'react';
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
  FlatList,
  StyleSheet,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';

import {
  useMessages,
  useIsLoading,
  usePaginationState,
  useMetrics,
  useTotalMessageCount,
  useChatActions,
} from './store';
import {OPSQLiteMessage} from './database';

// Constants
const CURRENT_USER_ID = 'user1';

// ============================================
// Helper functions
// ============================================

const formatTime = (timestamp: number): string => {
  const date = new Date(timestamp);
  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

const formatDate = (timestamp: number): string => {
  const date = new Date(timestamp);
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

// ============================================
// Memoized Message Item Component
// ============================================

interface MessageItemProps {
  id: string;
  content: string;
  createdAt: number;
  isSent: boolean;
  isMe: boolean;
  showDateSeparator: boolean;
}

const MessageItem = memo(
  ({content, createdAt, isSent, isMe, showDateSeparator}: MessageItemProps) => {
    return (
      <View>
        {showDateSeparator && (
          <View style={styles.dateSeparator}>
            <Text style={styles.dateSeparatorText}>{formatDate(createdAt)}</Text>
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
            <Text
              style={[
                styles.messageText,
                isMe ? styles.myMessageText : styles.theirMessageText,
              ]}>
              {content}
            </Text>
            <View style={styles.messageFooter}>
              <Text style={[styles.timeText, isMe && styles.myTimeText]}>
                {formatTime(createdAt)}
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
  (prevProps, nextProps) => {
    return (
      prevProps.id === nextProps.id &&
      prevProps.content === nextProps.content &&
      prevProps.createdAt === nextProps.createdAt &&
      prevProps.isSent === nextProps.isSent &&
      prevProps.isMe === nextProps.isMe &&
      prevProps.showDateSeparator === nextProps.showDateSeparator
    );
  },
);

MessageItem.displayName = 'OPSQLiteMessageItem';

// Props interface
interface ChatScreenOPSQLiteProps {
  conversationId: string;
  title?: string;
  onBack?: () => void;
}

const ChatScreenOPSQLite = ({
  conversationId,
  title = 'OP-SQLite + Zustand',
  onBack,
}: ChatScreenOPSQLiteProps) => {
  const [inputText, setInputText] = useState('');
  const flatListRef = useRef<FlatList>(null);

  // Use selective Zustand hooks for optimal re-renders
  const messages = useMessages();
  const isLoading = useIsLoading();
  const paginationState = usePaginationState();
  const metrics = useMetrics();
  const totalMessageCount = useTotalMessageCount();
  const {initializeChat, loadMoreMessages, sendMessage, getAverageInsertTime} = useChatActions();

  // Initialize chat when component mounts or conversationId changes
  useEffect(() => {
    initializeChat(conversationId);
  }, [conversationId, initializeChat]);

  // Reverse for chat display (newest at bottom)
  const reversedMessages = useMemo(() => {
    return [...messages].reverse();
  }, [messages]);

  // Pre-compute date separators
  const dateSeparatorIds = useMemo(() => {
    const ids = new Set<string>();
    let lastDateStr = '';

    for (let i = 0; i < reversedMessages.length; i++) {
      const msg = reversedMessages[i];
      const dateStr = new Date(msg.created_at).toDateString();

      if (dateStr !== lastDateStr) {
        ids.add(msg.id);
        lastDateStr = dateStr;
      }
    }
    return ids;
  }, [reversedMessages]);

  const dateSeparatorIdsRef = useRef(dateSeparatorIds);
  dateSeparatorIdsRef.current = dateSeparatorIds;

  const handleStartReached = useCallback(() => {
    if (!paginationState.isLoadingMore && paginationState.hasMoreMessages) {
      loadMoreMessages();
    }
  }, [paginationState.isLoadingMore, paginationState.hasMoreMessages, loadMoreMessages]);

  const renderMessage = useCallback(({item}: {item: OPSQLiteMessage}) => {
    const isMe = item.sender_id === CURRENT_USER_ID;
    const showDateSeparator = dateSeparatorIdsRef.current.has(item.id);

    return (
      <MessageItem
        id={item.id}
        content={item.content}
        createdAt={item.created_at}
        isSent={item.is_sent}
        isMe={isMe}
        showDateSeparator={showDateSeparator}
      />
    );
  }, []);

  const ListHeaderComponent = useMemo(() => {
    if (paginationState.isLoadingMore) {
      return (
        <View style={styles.loadingMoreContainer}>
          <ActivityIndicator size="small" color="#9B59B6" />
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

  const keyExtractor = useCallback((item: OPSQLiteMessage) => item.id, []);

  const handleSend = useCallback(() => {
    if (!inputText.trim()) return;

    const messageContent = inputText.trim();
    setInputText('');

    try {
      sendMessage(messageContent);
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({animated: true});
      }, 100);
    } catch (error) {
      console.error('Failed to send message:', error);
      setInputText(messageContent);
    }
  }, [inputText, sendMessage]);

  const avgInsertTime = getAverageInsertTime();

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={onBack}>
          <Text style={styles.backButtonText}>←</Text>
        </TouchableOpacity>
        <View style={[styles.avatar, {backgroundColor: '#9B59B6'}]}>
          <Text style={styles.avatarText}>OP</Text>
        </View>
        <View style={styles.headerInfo}>
          <Text style={styles.headerTitle}>{title}</Text>
          <Text style={styles.headerSubtitle}>OP-SQLite + Zustand</Text>
        </View>
      </View>

      {/* Metrics bar */}
      <View style={styles.metricsBar}>
        <View style={styles.metricItem}>
          <Text style={styles.metricValue}>
            {metrics.initialQueryTime?.toFixed(1) || '-'}ms
          </Text>
          <Text style={styles.metricLabel}>Initial</Text>
        </View>
        <View style={styles.metricItem}>
          <Text style={styles.metricValue}>
            {metrics.lastQueryTime?.toFixed(1) || '-'}ms
          </Text>
          <Text style={styles.metricLabel}>Last Query</Text>
        </View>
        <View style={styles.metricItem}>
          <Text style={styles.metricValue}>
            {avgInsertTime > 0 ? avgInsertTime.toFixed(1) : '-'}ms
          </Text>
          <Text style={styles.metricLabel}>Avg Insert</Text>
        </View>
        <View style={styles.metricItem}>
          <Text style={styles.metricValue}>{totalMessageCount}</Text>
          <Text style={styles.metricLabel}>Messages</Text>
        </View>
      </View>

      {/* Stats bar */}
      <View style={styles.statsBar}>
        <Text style={styles.statsText}>
          {isLoading
            ? 'Loading messages...'
            : `${totalMessageCount} messages${paginationState.hasMoreMessages ? ' (scroll up for more)' : ' (all loaded)'}`}
        </Text>
        <Text style={styles.noPollText}>No polling - Zustand reactive</Text>
      </View>

      {/* Messages */}
      <KeyboardAvoidingView
        style={styles.chatContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <View style={{flex: 1}}>
            {isLoading ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#9B59B6" />
                <Text style={styles.loadingText}>Loading messages...</Text>
              </View>
            ) : (
              <FlatList
                ref={flatListRef}
                data={reversedMessages}
                renderItem={renderMessage}
                keyExtractor={keyExtractor}
                ListHeaderComponent={ListHeaderComponent}
                contentContainerStyle={styles.messagesList}
                showsVerticalScrollIndicator={false}
                onStartReached={handleStartReached}
                onStartReachedThreshold={0.2}
                keyboardShouldPersistTaps="handled"
                removeClippedSubviews={true}
                maxToRenderPerBatch={15}
                windowSize={11}
                initialNumToRender={15}
                maintainVisibleContentPosition={{minIndexForVisible: 0}}
                extraData={dateSeparatorIds}
              />
            )}

            {/* Input bar */}
            <View style={styles.inputContainer}>
              <View style={styles.inputWrapper}>
                <TextInput
                  style={styles.textInput}
                  placeholder="Type a message"
                  placeholderTextColor="#8696A0"
                  value={inputText}
                  onChangeText={setInputText}
                  multiline
                />
              </View>
              <TouchableOpacity
                style={[styles.sendButton, inputText.trim() && styles.sendButtonActive]}
                onPress={handleSend}>
                <Text style={styles.sendButtonText}>{inputText.trim() ? '➤' : '🎤'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableWithoutFeedback>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B141A',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 10,
    backgroundColor: '#1F2C34',
  },
  backButton: {
    padding: 8,
  },
  backButtonText: {
    color: '#FFFFFF',
    fontSize: 24,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 10,
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 'bold',
  },
  headerInfo: {
    flex: 1,
    marginLeft: 12,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '600',
  },
  headerSubtitle: {
    color: '#8696A0',
    fontSize: 13,
  },
  metricsBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: '#1a1a2e',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#2a2a3e',
  },
  metricItem: {
    alignItems: 'center',
  },
  metricValue: {
    color: '#9B59B6',
    fontSize: 14,
    fontWeight: 'bold',
  },
  metricLabel: {
    color: '#8696A0',
    fontSize: 10,
  },
  statsBar: {
    backgroundColor: '#1F2C34',
    paddingVertical: 6,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#2a3942',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statsText: {
    color: '#8696A0',
    fontSize: 12,
  },
  noPollText: {
    color: '#9B59B6',
    fontSize: 10,
    fontWeight: '600',
  },
  chatContainer: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#8696A0',
    marginTop: 12,
    fontSize: 14,
  },
  messagesList: {
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  dateSeparator: {
    alignItems: 'center',
    marginVertical: 16,
  },
  dateSeparatorText: {
    backgroundColor: '#1F2C34',
    color: '#8696A0',
    fontSize: 12,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 8,
  },
  messageContainer: {
    marginVertical: 2,
    paddingHorizontal: 8,
  },
  myMessageContainer: {
    alignItems: 'flex-end',
  },
  theirMessageContainer: {
    alignItems: 'flex-start',
  },
  messageBubble: {
    maxWidth: '80%',
    padding: 8,
    borderRadius: 8,
  },
  myMessageBubble: {
    backgroundColor: '#5B2C6F',
    borderTopRightRadius: 2,
  },
  theirMessageBubble: {
    backgroundColor: '#1F2C34',
    borderTopLeftRadius: 2,
  },
  messageText: {
    fontSize: 15,
    lineHeight: 20,
  },
  myMessageText: {
    color: '#FFFFFF',
  },
  theirMessageText: {
    color: '#FFFFFF',
  },
  messageFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 4,
  },
  timeText: {
    fontSize: 11,
    color: '#8696A0',
  },
  myTimeText: {
    color: 'rgba(255, 255, 255, 0.6)',
  },
  checkmarks: {
    color: '#BB8FCE',
    fontSize: 12,
    marginLeft: 4,
  },
  loadingMoreContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
  },
  loadingMoreText: {
    color: '#8696A0',
    marginLeft: 8,
    fontSize: 13,
  },
  endOfMessages: {
    alignItems: 'center',
    paddingVertical: 16,
  },
  endOfMessagesText: {
    color: '#8696A0',
    fontSize: 13,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    padding: 8,
    backgroundColor: '#1F2C34',
  },
  inputWrapper: {
    flex: 1,
    backgroundColor: '#2A3942',
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginRight: 8,
  },
  textInput: {
    color: '#FFFFFF',
    fontSize: 16,
    maxHeight: 100,
    minHeight: 24,
  },
  sendButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#2A3942',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendButtonActive: {
    backgroundColor: '#9B59B6',
  },
  sendButtonText: {
    fontSize: 20,
  },
});

export default ChatScreenOPSQLite;
