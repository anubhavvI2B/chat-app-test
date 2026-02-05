import React, {useState, useEffect} from 'react';
import {View, Text, FlatList, TouchableOpacity} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Q} from '@nozbe/watermelondb';

import {styles} from './HomePage.styles';
import database from '../index';
import Conversation from '../models/Conversation';

// Custom hook to observe conversations from WatermelonDB
function useObservableConversations(): Conversation[] {
  const [conversations, setConversations] = useState<Conversation[]>([]);

  useEffect(() => {
    const subscription = database
      .get<Conversation>('conversations')
      .query(Q.sortBy('updated_at', Q.desc))
      .observe()
      .subscribe(newConversations => {
        setConversations(newConversations);
      });

    return () => subscription.unsubscribe();
  }, []);

  return conversations;
}

// Hook to get message count for a conversation
function useMessageCount(conversationId: string): number {
  const [count, setCount] = useState<number>(0);

  useEffect(() => {
    const subscription = database
      .get('messages')
      .query(Q.where('conversation_id', conversationId))
      .observeCount()
      .subscribe(newCount => {
        setCount(newCount);
      });

    return () => subscription.unsubscribe();
  }, [conversationId]);

  return count;
}

// Conversation type
export type ConversationType = 'p2p' | 'group';

// Props interface
interface HomePageProps {
  onSelectConversation: (
    conversationId: string,
    title: string,
    type: ConversationType,
    participantCount: number,
  ) => void;
  onResetDatabase?: () => void;
}

// Conversation item component with message count
const ConversationItem = ({
  conversation,
  onPress,
}: {
  conversation: Conversation;
  onPress: (type: ConversationType, participantCount: number) => void;
}) => {
  const messageCount = useMessageCount(conversation.id);
  const participants = conversation.participantIds.split(',');
  const isGroup = participants.length > 2;
  const participantCount = participants.length;

  const formatTime = (date: Date) => {
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (days === 0) {
      return date.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
    } else if (days === 1) {
      return 'Yesterday';
    } else if (days < 7) {
      return date.toLocaleDateString('en-US', {weekday: 'short'});
    }
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
  };

  const getInitials = (title: string) => {
    const words = title.split(' ');
    if (words.length >= 2) {
      return (words[0][0] + words[1][0]).toUpperCase();
    }
    return title.substring(0, 2).toUpperCase();
  };

  const handlePress = () => {
    onPress(isGroup ? 'group' : 'p2p', participantCount);
  };

  return (
    <TouchableOpacity style={styles.conversationItem} onPress={handlePress}>
      <View style={[styles.avatar, isGroup && styles.groupAvatar]}>
        <Text style={styles.avatarText}>{getInitials(conversation.title)}</Text>
        {isGroup && (
          <View style={styles.groupBadge}>
            <Text style={styles.groupBadgeText}>{participantCount}</Text>
          </View>
        )}
      </View>
      <View style={styles.conversationInfo}>
        <View style={styles.conversationHeader}>
          <Text style={styles.conversationTitle} numberOfLines={1}>
            {conversation.title}
          </Text>
          <Text style={styles.conversationTime}>
            {formatTime(conversation.updatedAt)}
          </Text>
        </View>
        <View style={styles.conversationPreview}>
          <Text style={styles.previewText} numberOfLines={1}>
            {conversation.lastMessage || 'No messages yet'}
          </Text>
          {messageCount > 0 && (
            <View style={styles.messageCount}>
              <Text style={styles.messageCountText}>
                {messageCount > 999 ? `${Math.floor(messageCount / 1000)}k` : messageCount}
              </Text>
            </View>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
};

const HomePage = ({onSelectConversation, onResetDatabase}: HomePageProps) => {
  const conversations = useObservableConversations();

  const renderConversation = ({item}: {item: Conversation}) => (
    <ConversationItem
      conversation={item}
      onPress={(type, participantCount) =>
        onSelectConversation(item.id, item.title, type, participantCount)
      }
    />
  );

  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyIcon}>💬</Text>
      <Text style={styles.emptyText}>
        No conversations yet.{'\n'}Start a new chat!
      </Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Chats</Text>
        <Text style={styles.headerSubtitle}>
          {conversations.length} conversation{conversations.length !== 1 ? 's' : ''}
        </Text>
      </View>

      {/* Stats - real-time conversation count */}
      <View style={styles.statsBar}>
        <Text style={styles.statsText}>
          Conversations: {conversations.length} (real-time via observable)
        </Text>
      </View>

      {/* Conversation list */}
      <FlatList
        style={styles.conversationList}
        data={conversations}
        renderItem={renderConversation}
        keyExtractor={item => item.id}
        ListEmptyComponent={renderEmpty}
        showsVerticalScrollIndicator={false}
      />

      {/* Reset Database Button (for development) */}
      {onResetDatabase && (
        <TouchableOpacity style={styles.resetButton} onPress={onResetDatabase}>
          <Text style={styles.resetButtonText}>Reset DB</Text>
        </TouchableOpacity>
      )}

      {/* FAB for new chat */}
      <TouchableOpacity style={styles.fab}>
        <Text style={styles.fabText}>+</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
};

export default HomePage;
