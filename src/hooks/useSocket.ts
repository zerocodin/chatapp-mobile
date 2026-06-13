import { useEffect, useRef, useCallback } from 'react';
import { Socket } from 'socket.io-client';
import { initializeSocket, disconnectSocket } from '../config/socket';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';

export const useSocket = () => {
  const { isAuthenticated, token, user } = useAuth();
  const { addMessage, currentConversation, fetchConversations } = useChat();
  const socketRef = useRef<Socket | null>(null);

  // Use refs to avoid stale closures in socket event listeners.
  // Socket listeners are set up once in useEffect, but they need access
  // to the latest values of these state variables.
  const userRef = useRef(user);
  const currentConversationRef = useRef(currentConversation);
  const fetchConversationsRef = useRef(fetchConversations);
  const addMessageRef = useRef(addMessage);

  // Keep refs in sync with latest state
  userRef.current = user;
  currentConversationRef.current = currentConversation;
  fetchConversationsRef.current = fetchConversations;
  addMessageRef.current = addMessage;

  useEffect(() => {
    if (isAuthenticated && token) {
      const connectSocket = async () => {
        const socket = await initializeSocket();
        socketRef.current = socket;

        // Listen for new messages from other users
        socket.on('message:received', (message: any) => {
          const senderId = typeof message.senderId === 'string'
            ? message.senderId
            : message.senderId?._id;

          // Skip own messages (already added by sendMessage)
          if (senderId === userRef.current?._id) return;

          const conv = currentConversationRef.current;

          // If this message is for the currently-open conversation, add it to the message list
          if (conv && message.conversationId === conv._id) {
            addMessageRef.current(message);
          }

          // Always refresh conversation list so ChatListScreen shows updated lastMessage
          fetchConversationsRef.current();
        });

        // Listen for new conversation events (sent when someone messages you for first time)
        socket.on('new:conversation', (_data: any) => {
          console.log('[Socket] New conversation event, refreshing list');
          fetchConversationsRef.current();
        });

        // Listen for typing indicators
        socket.on('message:typing', (data: any) => {
          console.log('Typing:', data);
        });

        // Join conversation room if already viewing a chat
        if (currentConversationRef.current) {
          socket.emit('conversation:join', currentConversationRef.current._id);
        }
      };

      connectSocket();

      return () => {
        disconnectSocket();
      };
    }

    return () => {
      disconnectSocket();
    };
  }, [isAuthenticated, token]);

  // Join/leave conversation rooms when navigating chats
  useEffect(() => {
    if (socketRef.current && currentConversation) {
      socketRef.current.emit('conversation:join', currentConversation._id);
    }
    return () => {
      if (socketRef.current && currentConversation) {
        socketRef.current.emit('conversation:leave', currentConversation._id);
      }
    };
  }, [currentConversation?._id]);

  return socketRef.current;
};