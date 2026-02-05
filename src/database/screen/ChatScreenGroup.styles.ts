import {StyleSheet} from 'react-native';

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B141A',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0B141A',
  },
  loadingText: {
    marginTop: 16,
    color: '#8696A0',
    fontSize: 16,
  },
  // Header styles
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1F2C34',
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#0B141A',
  },
  backButton: {
    padding: 8,
  },
  backButtonText: {
    color: '#8696A0',
    fontSize: 24,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#00A884',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 4,
  },
  avatarText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
  },
  headerInfo: {
    flex: 1,
    marginLeft: 12,
  },
  headerTitle: {
    color: '#E9EDEF',
    fontSize: 17,
    fontWeight: '600',
  },
  headerSubtitle: {
    color: '#8696A0',
    fontSize: 13,
  },
  headerActions: {
    flexDirection: 'row',
  },
  headerIcon: {
    padding: 8,
    marginLeft: 4,
  },
  headerIconText: {
    fontSize: 20,
  },
  // Stats bar - enhanced for performance monitoring
  statsBar: {
    backgroundColor: '#182229',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  statsText: {
    color: '#8696A0',
    fontSize: 12,
    textAlign: 'center',
  },
  performanceStats: {
    backgroundColor: '#1A2930',
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexDirection: 'row',
    justifyContent: 'space-around',
    borderBottomWidth: 1,
    borderBottomColor: '#0B141A',
  },
  statItem: {
    alignItems: 'center',
  },
  statValue: {
    color: '#25D366',
    fontSize: 14,
    fontWeight: 'bold',
  },
  statLabel: {
    color: '#8696A0',
    fontSize: 10,
    marginTop: 2,
  },
  // Chat container
  chatContainer: {
    flex: 1,
    backgroundColor: '#0B141A',
  },
  messagesList: {
    paddingHorizontal: 8,
    paddingBottom: 8,
  },
  // Message styles
  messageContainer: {
    marginVertical: 2,
    maxWidth: '80%',
  },
  myMessageContainer: {
    alignSelf: 'flex-end',
  },
  theirMessageContainer: {
    alignSelf: 'flex-start',
  },
  messageBubble: {
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minWidth: 80,
  },
  myMessageBubble: {
    backgroundColor: '#005C4B',
    borderTopRightRadius: 0,
  },
  theirMessageBubble: {
    backgroundColor: '#1F2C34',
    borderTopLeftRadius: 0,
  },
  // Group specific - sender name
  senderName: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 4,
  },
  messageText: {
    fontSize: 16,
    lineHeight: 22,
  },
  myMessageText: {
    color: '#E9EDEF',
  },
  theirMessageText: {
    color: '#E9EDEF',
  },
  messageFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    marginTop: 4,
  },
  timeText: {
    fontSize: 11,
  },
  myTimeText: {
    color: '#8ADBCE',
  },
  theirTimeText: {
    color: '#8696A0',
  },
  checkmarks: {
    color: '#53BDEB',
    fontSize: 12,
    marginLeft: 4,
  },
  // Date separator
  dateSeparator: {
    alignSelf: 'center',
    backgroundColor: '#182229',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    marginVertical: 12,
  },
  dateSeparatorText: {
    color: '#8696A0',
    fontSize: 12,
  },
  // Loading more (pagination)
  loadingMoreContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 16,
  },
  loadingMoreText: {
    color: '#8696A0',
    marginLeft: 8,
    fontSize: 14,
  },
  endOfMessages: {
    alignItems: 'center',
    paddingVertical: 16,
  },
  endOfMessagesText: {
    color: '#8696A0',
    fontSize: 13,
    fontStyle: 'italic',
  },
  // Input styles
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 8,
    paddingVertical: 8,
    backgroundColor: '#0B141A',
  },
  attachButton: {
    padding: 8,
  },
  attachButtonText: {
    fontSize: 24,
  },
  inputWrapper: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: '#1F2C34',
    borderRadius: 24,
    paddingHorizontal: 12,
    marginHorizontal: 8,
    minHeight: 44,
    maxHeight: 120,
  },
  textInput: {
    flex: 1,
    color: '#E9EDEF',
    fontSize: 16,
    paddingVertical: 10,
    maxHeight: 100,
  },
  emojiButton: {
    padding: 4,
    marginBottom: 6,
  },
  emojiButtonText: {
    fontSize: 22,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1F2C34',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendButtonActive: {
    backgroundColor: '#25D366',
  },
  sendButtonText: {
    fontSize: 20,
  },
});
