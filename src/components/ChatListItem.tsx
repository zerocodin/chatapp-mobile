import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image } from 'react-native';
import UserAvatar from './UserAvatar';

interface Participant {
  _id: string;
  name: string;
  email: string;
  profileImage: string;
}

interface Conversation {
  _id: string;
  participants: Participant[];
  lastMessage: {
    content: string;
    senderId: string;
    timestamp: string;
  };
}

interface Props {
  conversation: Conversation;
  currentUserId: string;
  onPress: () => void;
}

const ChatListItem: React.FC<Props> = ({ conversation, currentUserId, onPress }) => {
  const otherParticipant = conversation.participants.find(
    (p) => p._id !== currentUserId
  );

  const formatTime = (timestamp: string) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (days === 0) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } else if (days === 1) {
      return 'Yesterday';
    } else if (days < 7) {
      return date.toLocaleDateString([], { weekday: 'short' });
    }
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  const isMyMessage = conversation.lastMessage?.senderId === currentUserId;

  return (
    <TouchableOpacity style={styles.container} onPress={onPress} activeOpacity={0.7}>
      <UserAvatar
        uri={otherParticipant?.profileImage}
        name={otherParticipant?.name || 'Unknown'}
        size={52}
      />
      <View style={styles.content}>
        <View style={styles.topRow}>
          <Text style={styles.name} numberOfLines={1}>
            {otherParticipant?.name || 'Unknown User'}
          </Text>
          {conversation.lastMessage?.timestamp && (
            <Text style={styles.time}>
              {formatTime(conversation.lastMessage.timestamp)}
            </Text>
          )}
        </View>
        <View style={styles.bottomRow}>
          <Text style={styles.lastMessage} numberOfLines={1}>
            {isMyMessage ? 'You: ' : ''}
            {conversation.lastMessage?.content || 'No messages yet'}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 0.5,
    borderBottomColor: '#e0e0e0',
  },
  content: {
    flex: 1,
    marginLeft: 12,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  name: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    flex: 1,
  },
  time: {
    fontSize: 12,
    color: '#999',
    marginLeft: 8,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  lastMessage: {
    fontSize: 14,
    color: '#666',
    flex: 1,
  },
});

export default ChatListItem;