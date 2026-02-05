import React, {useState, useRef, useCallback} from 'react';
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

import {styles} from './ChatScreenP2P.styles';
import database from '../index';
import Message from '../models/Message';
import {usePaginatedMessages, INITIAL_BATCH_SIZE, LOAD_MORE_BATCH_SIZE} from '../hooks';

// Constants
const CURRENT_USER_ID = 'user1';

// Props interface
interface ChatScreenP2PProps {
  conversationId: string;
  title?: string;
  onBack?: () => void;
}

const ChatScreenP2P = ({conversationId, title = 'User 2', onBack}: ChatScreenP2PProps) => {
  const [inputText, setInputText] = useState('');
  const flatListRef = useRef<FlatList>(null);

  // Use paginated messages hook with cursor-based pagination
  const {
    messages,
    paginationState,
    loadMoreMessages,
    isLoading,
    totalMessageCount,
  } = usePaginatedMessages(conversationId);

  // Handle loading more messages when scrolling toward older messages
  const handleEndReached = useCallback(() => {
    if (!paginationState.isLoadingMore && paginationState.hasMoreMessages) {
      loadMoreMessages();
    }
  }, [paginationState.isLoadingMore, paginationState.hasMoreMessages, loadMoreMessages]);

  // Format timestamp - accepts Date from WatermelonDB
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

  // Check if we should show date separator
  const shouldShowDateSeparator = (currentMsg: Message, prevMsg: Message | null) => {
    if (!prevMsg) return true;
    const currentDate = currentMsg.createdAt.toDateString();
    const prevDate = prevMsg.createdAt.toDateString();
    return currentDate !== prevDate;
  };

  // Render message bubble
  const renderMessage = ({item, index}: {item: Message; index: number}) => {
    const isMe = item.senderId === CURRENT_USER_ID;
    const prevMessage = index < messages.length - 1 ? messages[index + 1] : null;
    const showDateSeparator = shouldShowDateSeparator(item, prevMessage);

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
            <Text style={[styles.messageText, isMe ? styles.myMessageText : styles.theirMessageText]}>
              {item.content}
            </Text>
            <View style={styles.messageFooter}>
              <Text style={[styles.timeText, isMe ? styles.myTimeText : styles.theirTimeText]}>
                {formatTime(item.createdAt)}
              </Text>
              {isMe && (
                <Text style={styles.checkmarks}>
                  {item.isSent ? '✓✓' : '✓'}
                </Text>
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

  // Send message handler - writes directly to WatermelonDB
  const handleSend = async () => {
    if (!inputText.trim()) return;

    const messageContent = inputText.trim();
    setInputText(''); // Clear input immediately for better UX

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

      {/* Stats bar - shows real-time message count with pagination info */}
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
              <FlatList
                ref={flatListRef}
                data={messages}
                renderItem={renderMessage}
                keyExtractor={item => item.id}
                inverted
                ListFooterComponent={renderListFooter}
                contentContainerStyle={styles.messagesList}
                showsVerticalScrollIndicator={false}
                // Pagination: trigger load more when 80% scrolled toward older messages
                // Since list is inverted, onEndReached triggers near the top (older messages)
                onEndReached={handleEndReached}
                onEndReachedThreshold={0.2}
                // Maintain scroll position when loading older messages
                maintainVisibleContentPosition={{
                  minIndexForVisible: 0,
                }}
                keyboardShouldPersistTaps="handled"
                // Performance optimizations
                removeClippedSubviews={true}
                maxToRenderPerBatch={20}
                updateCellsBatchingPeriod={50}
                windowSize={21}
                initialNumToRender={15}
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
