import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useChat } from '../context/ChatContext';
import { useAuth } from '../context/AuthContext';
import MessageBubble from '../components/MessageBubble';
import InputBar from '../components/InputBar';
import UserAvatar from '../components/UserAvatar';

const ChatScreen: React.FC<{ navigation: any; route: any }> = ({ navigation, route }) => {
  const { conversation } = route.params;
  const { user } = useAuth();
  const {
    messages,
    isLoadingMessages,
    isLoadingMore,
    hasMoreMessages,
    fetchMessages,
    loadMoreMessages,
    sendMessage,
    setCurrentConversation,
  } = useChat();

  const flatListRef = useRef<FlatList>(null);

  useEffect(() => {
    setCurrentConversation(conversation);
    fetchMessages(conversation._id);

    // Set up navigation header
    const otherParticipant = conversation.participants.find(
      (p: any) => p._id !== user?._id
    );
    navigation.setOptions({
      headerTitle: () => (
        <View style={styles.headerTitleContainer}>
          <UserAvatar
            uri={otherParticipant?.profileImage}
            name={otherParticipant?.name || 'Unknown'}
            size={36}
          />
          <View style={styles.headerTextContainer}>
            <Text style={styles.headerName} numberOfLines={1}>
              {otherParticipant?.name || 'Unknown'}
            </Text>
            <Text style={styles.headerStatus}>
              {otherParticipant?.status === 'online' ? 'Online' : 'Offline'}
            </Text>
          </View>
        </View>
      ),
    });

    return () => {
      setCurrentConversation(null);
    };
  }, [conversation._id]);

  const handleSend = async (text: string) => {
    try {
      await sendMessage(text);
      // Scroll to bottom after sending
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    } catch (error: any) {
      // Message will be received via socket
      console.warn('Send error:', error);
    }
  };

  const handleLoadMore = () => {
    if (hasMoreMessages && !isLoadingMore) {
      loadMoreMessages(conversation._id);
    }
  };

  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: false });
      }, 200);
    }
  }, [messages.length]);

  const renderMessage = ({ item }: { item: any }) => {
    const isOwn =
      (typeof item.senderId === 'string' && item.senderId === user?._id) ||
      (typeof item.senderId === 'object' && item.senderId._id === user?._id);
    return <MessageBubble message={item} isOwn={isOwn} />;
  };

  const renderFooter = () => {
    if (!isLoadingMore) return null;
    return (
      <View style={styles.loadingMore}>
        <Text style={styles.loadingMoreText}>Loading older messages...</Text>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'android' ? undefined : 'padding'}
      keyboardVerticalOffset={Platform.OS === 'android' ? 0 : 90}>
      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={(item) => item._id}
        renderItem={renderMessage}
        contentContainerStyle={styles.messageList}
        onEndReached={handleLoadMore}
        onEndReachedThreshold={0.3}
        ListFooterComponent={renderFooter}
        onContentSizeChange={() =>
          flatListRef.current?.scrollToEnd({ animated: false })
        }
        ListEmptyComponent={
          isLoadingMessages ? (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>Loading messages...</Text>
            </View>
          ) : (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>No messages yet</Text>
              <Text style={styles.emptySubtext}>Say hello!</Text>
            </View>
          )
        }
      />
      <InputBar onSend={handleSend} />
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#E5DDD5',
  },
  headerTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerTextContainer: {
    marginLeft: 10,
  },
  headerName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
  headerStatus: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.8)',
  },
  messageList: {
    paddingVertical: 8,
    flexGrow: 1,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 200,
  },
  emptyText: {
    fontSize: 18,
    color: '#999',
    marginBottom: 4,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#bbb',
  },
  loadingMore: {
    paddingVertical: 10,
    alignItems: 'center',
  },
  loadingMoreText: {
    fontSize: 12,
    color: '#999',
  },
});

export default ChatScreen;