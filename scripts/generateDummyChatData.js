const fs = require('fs');
const path = require('path');

function makeP2PChatData(conversationId, title, count = 10000, userSuffix = '') {
  const participants = ['user1', `user2${userSuffix}`];
  const messages = [];
  const startTime = Date.now() - count * 1000;

  for (let i = 0; i < count; i += 1) {
    const senderId = participants[i % participants.length];
    const timestamp = startTime + i * 1000;
    messages.push({
      id: `${conversationId}-msg-${i + 1}`,
      conversationId,
      senderId,
      content: `${title} message ${i + 1} from ${senderId}`,
      isSent: true,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  }

  const lastMessage = messages[messages.length - 1];
  return {
    type: 'p2p',
    conversationId,
    title,
    participants,
    lastMessage: lastMessage ? lastMessage.content : null,
    lastUpdated: lastMessage ? lastMessage.updatedAt : startTime,
    messages,
  };
}

function makeGroupChatData(count = 50000) {
  const conversationId = 'group-conversation-1';
  const title = 'Team Chat';
  const participants = ['user1', 'user2', 'user3', 'user4', 'user5'];
  const messages = [];
  const startTime = Date.now() - count * 1000;

  for (let i = 0; i < count; i += 1) {
    const senderId = participants[i % participants.length];
    const timestamp = startTime + i * 1000;
    messages.push({
      id: `group-msg-${i + 1}`,
      conversationId,
      senderId,
      content: `Group message ${i + 1} from ${senderId}`,
      isSent: true,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  }

  const lastMessage = messages[messages.length - 1];
  return {
    type: 'group',
    conversationId,
    title,
    participants,
    lastMessage: lastMessage ? lastMessage.content : null,
    lastUpdated: lastMessage ? lastMessage.updatedAt : startTime,
    messages,
  };
}

function writeJSON(relativePath, data) {
  const outPath = path.join(__dirname, '..', 'src', 'database', 'mock', relativePath);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(data, null, 2), 'utf8');
}

function main() {
  // First P2P conversation - 10k messages
  const p2pData1 = makeP2PChatData('p2p-conversation-1', 'John Doe', 10000, '');
  
  // Second P2P conversation - 50k messages to test observable performance
  const p2pData2 = makeP2PChatData('p2p-conversation-2', 'Jane Smith (50k)', 50000, '-jane');
  
  // Group chat - 50k messages
  const groupData = makeGroupChatData(50000);

  writeJSON('p2pChat.json', p2pData1);
  writeJSON('p2pChat2.json', p2pData2);
  writeJSON('groupChat.json', groupData);

  console.log('Generated dummy chat data:');
  console.log('P2P Chat 1 (John Doe):', p2pData1.messages.length, 'messages');
  console.log('P2P Chat 2 (Jane Smith):', p2pData2.messages.length, 'messages');
  console.log('Group Chat:', groupData.messages.length, 'messages');
}

main();

