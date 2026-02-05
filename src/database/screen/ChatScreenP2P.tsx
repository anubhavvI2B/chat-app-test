import React, {useState, useRef, useCallback, memo, useMemo} from 'react';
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
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import {FlashList, FlashListRef} from '@shopify/flash-list';
import {SafeAreaView} from 'react-native-safe-area-context';

import {styles} from './ChatScreenP2P.styles';
import database from '../index';
import Message from '../models/Message';
import {usePaginatedMessages} from '../hooks';

// Constants
const CURRENT_USER_ID = 'user1';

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

// ============================================
// Memoized Message Item Component
// Uses primitive props for optimal memoization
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
    const date = useMemo(() => new Date(createdAt), [createdAt]);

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
  // Custom comparison for efficient memoization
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

MessageItem.displayName = 'MessageItem';

// Props interface
interface ChatScreenP2PProps {
  conversationId: string;
  title?: string;
  onBack?: () => void;
}

const ChatScreenP2P = ({conversationId, title = 'User 2', onBack}: ChatScreenP2PProps) => {
  const [inputText, setInputText] = useState('');
  const flashListRef = useRef<FlashListRef<Message>>(null);

  // Use optimized paginated messages hook
  const {
    messages,
    paginationState,
    loadMoreMessages,
    isLoading,
    totalMessageCount,
  } = usePaginatedMessages(conversationId);

  // FlashList v2: Reverse messages for chat (newest at bottom)
  // Original messages are sorted DESC (newest first), we need ASC (oldest first)
  const reversedMessages = useMemo(() => {
    return [...messages].reverse();
  }, [messages]);

  // Store refs for stable callbacks - prevents recreation on state changes
  const paginationStateRef = useRef(paginationState);
  paginationStateRef.current = paginationState;
  const loadMoreMessagesRef = useRef(loadMoreMessages);
  loadMoreMessagesRef.current = loadMoreMessages;

  // FlashList v2: Use onStartReached instead of onEndReached for loading older messages
  // Since data is reversed, "start" is now where older messages are
  const handleStartReached = useCallback(() => {
    const state = paginationStateRef.current;
    if (!state.isLoadingMore && state.hasMoreMessages) {
      loadMoreMessagesRef.current();
    }
  }, []);

  // Pre-compute date separator flags using useMemo
  // Since messages are now in ASC order (oldest first), process normally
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

  // Stable render function with primitive props
  const renderMessage = useCallback(({item}: {item: Message}) => {
    const isMe = item.senderId === CURRENT_USER_ID;
    const showDateSeparator = dateSeparatorIdsRef.current.has(item.id);

    return (
      <MessageItem
        id={item.id}
        content={item.content}
        createdAt={item.createdAt.getTime()}
        isSent={item.isSent}
        isMe={isMe}
        showDateSeparator={showDateSeparator}
      />
    );
  }, []);

  // Memoized header component (appears at top - older messages)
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
          <Text style={styles.headerSubtitle}>online</Text>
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

      {/* Stats bar */}
      <View style={styles.statsBar}>
        <Text style={styles.statsText}>
          {isLoading
            ? 'Loading messages...'
            : `${totalMessageCount} messages loaded${paginationState.hasMoreMessages ? ' (scroll up for more)' : ' (all loaded)'}`}
        </Text>
      </View>

      {/* Messages */}
      <KeyboardAvoidingView
        style={styles.chatContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}>
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <View style={{flex: 1}}>
            {isLoading ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#25D366" />
                <Text style={styles.loadingText}>Loading messages...</Text>
              </View>
            ) : (
              <FlashList
                ref={flashListRef}
                data={reversedMessages}
                renderItem={renderMessage}
                keyExtractor={keyExtractor}
                ListHeaderComponent={ListHeaderComponent}
                contentContainerStyle={styles.messagesList}
                showsVerticalScrollIndicator={false}
                // FlashList v2: Load older messages when reaching the start (top)
                onStartReached={handleStartReached}
                onStartReachedThreshold={0.2}
                keyboardShouldPersistTaps="handled"
                // Maintain scroll position for chat (newest messages at bottom)
                maintainVisibleContentPosition={{
                  autoscrollToTopThreshold: 100,
                }}
                // Extra data for re-render triggers
                extraData={dateSeparatorIds}
              />
            )}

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
                style={[styles.sendButton, inputText.trim() ? styles.sendButtonActive : null]}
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

export default ChatScreenP2P;
