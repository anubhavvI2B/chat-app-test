import React, {useState, useRef, useEffect, useCallback} from 'react';
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
  TouchableWithoutFeedback,
  ActivityIndicator,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';

import {styles} from './ChatScreenGroup.styles';
import database from '../index';
import Message from '../models/Message';
import {usePaginatedMessages, INITIAL_BATCH_SIZE, LOAD_MORE_BATCH_SIZE} from '../hooks';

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
  const flatListRef = useRef<FlatList>(null);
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

  // Handle loading more messages when scrolling toward older messages
  const handleEndReached = useCallback(() => {
    if (!paginationState.isLoadingMore && paginationState.hasMoreMessages) {
      loadMoreMessages();
    }
  }, [paginationState.isLoadingMore, paginationState.hasMoreMessages, loadMoreMessages]);

  // Update message count in perf stats when messages change
  useEffect(() => {
    setPerfStats(prev => ({...prev, messageCount: totalMessageCount}));
  }, [totalMessageCount]);

  // Track first render time after messages load
  useEffect(() => {
    if (messages.length > 0 && !hasLoggedFirstRender.current) {
      renderStartTime.current = performance.now();
    }
  }, [messages.length]);

  // This runs after the FlatList has rendered
  const onListLayout = useCallback(() => {
    if (
      messages.length > 0 &&
      !hasLoggedFirstRender.current &&
      renderStartTime.current > 0
    ) {
      const renderTime = performance.now() - renderStartTime.current;
      console.log(`🎨 [GroupChat] First render completed in ${renderTime.toFixed(2)}ms`);
      hasLoggedFirstRender.current = true;
      setPerfStats(prev => ({...prev, firstRenderTime: renderTime}));
    }
  }, [messages.length]);

  // Format timestamp
  const formatTime = (date: Date) => {
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  };

  // Format date for date separators
  const formatDate = (date: Date) => {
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

  // Get sender display name
  const getSenderName = (senderId: string) => {
    const names: {[key: string]: string} = {
      user1: 'You',
      user2: 'Alice',
      user3: 'Bob',
      user4: 'Charlie',
      user5: 'Diana',
    };
    return names[senderId] || senderId;
  };

  // Check if we should show date separator
  const shouldShowDateSeparator = (currentMsg: Message, prevMsg: Message | null) => {
    if (!prevMsg) return true;
    const currentDate = currentMsg.createdAt.toDateString();
    const prevDate = prevMsg.createdAt.toDateString();
    return currentDate !== prevDate;
  };

  // Render message bubble with sender info for group
  const renderMessage = ({item, index}: {item: Message; index: number}) => {
    const isMe = item.senderId === CURRENT_USER_ID;
    const prevMessage = index < messages.length - 1 ? messages[index + 1] : null;
    const showDateSeparator = shouldShowDateSeparator(item, prevMessage);
    const senderColor = SENDER_COLORS[item.senderId] || '#8696A0';

    return (
      <View>
        {showDateSeparator && (
          <View style={styles.dateSeparator}>
            <Text style={styles.dateSeparatorText}>{formatDate(item.createdAt)}</Text>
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
                {getSenderName(item.senderId)}
              </Text>
            )}
            <Text
              style={[
                styles.messageText,
                isMe ? styles.myMessageText : styles.theirMessageText,
              ]}>
              {item.content}
            </Text>
            <View style={styles.messageFooter}>
              <Text
                style={[styles.timeText, isMe ? styles.myTimeText : styles.theirTimeText]}>
                {formatTime(item.createdAt)}
              </Text>
              {isMe && (
                <Text style={styles.checkmarks}>{item.isSent ? '✓✓' : '✓'}</Text>
              )}
            </View>
          </View>
        </View>
      </View>
    );
  };

  // Render footer (appears at top since list is inverted)
  // Shows loading indicator when fetching more, or "Beginning" when all loaded
  const renderListFooter = () => {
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
  };

  // Send message handler
  const handleSend = async () => {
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
      console.log('✅ Message saved to database');
    } catch (error) {
      console.error('❌ Failed to save message:', error);
      setInputText(messageContent);
    }
  };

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

      {/* Stats bar - shows real-time message count with pagination info */}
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
              <FlatList
                ref={flatListRef}
                data={messages}
                renderItem={renderMessage}
                keyExtractor={item => item.id}
                inverted
                ListFooterComponent={renderListFooter}
                contentContainerStyle={styles.messagesList}
                showsVerticalScrollIndicator={false}
                onLayout={onListLayout}
                // Pagination: trigger load more when 80% scrolled toward older messages
                // Since list is inverted, onEndReached triggers near the top (older messages)
                onEndReached={handleEndReached}
                onEndReachedThreshold={0.2}
                // Performance optimizations for large lists
                removeClippedSubviews={true}
                maxToRenderPerBatch={20}
                updateCellsBatchingPeriod={50}
                windowSize={21}
                initialNumToRender={15}
                getItemLayout={undefined} // Let FlatList handle variable heights
                // Maintain scroll position when loading older messages
                maintainVisibleContentPosition={{
                  minIndexForVisible: 0,
                }}
                keyboardShouldPersistTaps="handled"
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
