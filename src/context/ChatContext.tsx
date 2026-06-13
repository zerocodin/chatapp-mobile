import React, { createContext, useContext, useReducer, ReactNode, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from '../config/api';

const CACHE_KEY_CONVERSATIONS = '@chatapp_cached_conversations';
const CACHE_KEY_MESSAGES_PREFIX = '@chatapp_cached_messages_';
const MESSAGES_PAGE_SIZE = 30;

// Types
interface Message {
  _id: string;
  conversationId: string;
  senderId: { _id: string; name: string; email: string; profileImage: string } | string;
  content: string;
  messageType: 'text' | 'image' | 'video' | 'file';
  mediaUrl: string;
  readBy: string[];
  createdAt: string;
}

interface Participant {
  _id: string;
  name: string;
  email: string;
  profileImage: string;
  status: string;
}

interface Conversation {
  _id: string;
  participants: Participant[];
  lastMessage: { content: string; senderId: string; timestamp: string };
  updatedAt: string;
}

interface ChatState {
  conversations: Conversation[];
  currentConversation: Conversation | null;
  messages: Message[];
  isLoadingConversations: boolean;
  isLoadingMessages: boolean;
  isLoadingMore: boolean;
  hasMoreMessages: boolean;
  currentPage: number;
  error: string | null;
}

type ChatAction =
  | { type: 'SET_CONVERSATIONS'; payload: Conversation[] }
  | { type: 'ADD_CONVERSATION'; payload: Conversation }
  | { type: 'SET_CURRENT_CONVERSATION'; payload: Conversation | null }
  | { type: 'SET_MESSAGES'; payload: Message[] }
  | { type: 'PREPEND_MESSAGES'; payload: { messages: Message[]; hasMore: boolean; page: number } }
  | { type: 'ADD_MESSAGE'; payload: Message }
  | { type: 'UPDATE_LAST_MESSAGE'; payload: { conversationId: string; lastMessage: Conversation['lastMessage'] } }
  | { type: 'SET_LOADING_CONVERSATIONS'; payload: boolean }
  | { type: 'SET_LOADING_MESSAGES'; payload: boolean }
  | { type: 'SET_LOADING_MORE'; payload: boolean }
  | { type: 'SET_ERROR'; payload: string | null }
  | { type: 'CLEAR_CHAT' };

interface ChatContextType extends ChatState {
  fetchConversations: () => Promise<void>;
  fetchMessages: (conversationId: string) => Promise<void>;
  loadMoreMessages: (conversationId: string) => Promise<void>;
  sendMessage: (content: string, messageType?: string) => Promise<void>;
  setCurrentConversation: (conversation: Conversation | null) => void;
  createConversation: (participantId: string) => Promise<Conversation>;
  addMessage: (message: Message) => void;
}

const ChatContext = createContext<ChatContextType | undefined>(undefined);

const initialState: ChatState = {
  conversations: [],
  currentConversation: null,
  messages: [],
  isLoadingConversations: false,
  isLoadingMessages: false,
  isLoadingMore: false,
  hasMoreMessages: true,
  currentPage: 1,
  error: null,
};

function chatReducer(state: ChatState, action: ChatAction): ChatState {
  switch (action.type) {
    case 'SET_CONVERSATIONS':
      return { ...state, conversations: action.payload, isLoadingConversations: false };
    case 'ADD_CONVERSATION':
      return {
        ...state,
        conversations: [action.payload, ...state.conversations.filter(c => c._id !== action.payload._id)],
      };
    case 'SET_CURRENT_CONVERSATION':
      return { ...state, currentConversation: action.payload, messages: [], currentPage: 1, hasMoreMessages: true };
    case 'SET_MESSAGES':
      return { ...state, messages: action.payload, isLoadingMessages: false };
    case 'PREPEND_MESSAGES':
      return {
        ...state,
        messages: [...action.payload.messages, ...state.messages],
        hasMoreMessages: action.payload.hasMore,
        currentPage: action.payload.page,
        isLoadingMore: false,
      };
    case 'ADD_MESSAGE':
      return {
        ...state,
        messages: [...state.messages, action.payload],
      };
    case 'UPDATE_LAST_MESSAGE':
      return {
        ...state,
        conversations: state.conversations.map(c =>
          c._id === action.payload.conversationId
            ? { ...c, lastMessage: action.payload.lastMessage, updatedAt: action.payload.lastMessage.timestamp }
            : c
        ),
      };
    case 'SET_LOADING_CONVERSATIONS':
      return { ...state, isLoadingConversations: action.payload };
    case 'SET_LOADING_MESSAGES':
      return { ...state, isLoadingMessages: action.payload };
    case 'SET_LOADING_MORE':
      return { ...state, isLoadingMore: action.payload };
    case 'SET_ERROR':
      return { ...state, error: action.payload };
    case 'CLEAR_CHAT':
      return { ...state, currentConversation: null, messages: [] };
    default:
      return state;
  }
}

export const ChatProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [state, dispatch] = useReducer(chatReducer, initialState);

  const fetchConversations = useCallback(async () => {
    dispatch({ type: 'SET_LOADING_CONVERSATIONS', payload: true });
    try {
      // Try cache first for instant display
      const cached = await AsyncStorage.getItem(CACHE_KEY_CONVERSATIONS);
      if (cached) {
        const parsed = JSON.parse(cached);
        dispatch({ type: 'SET_CONVERSATIONS', payload: parsed });
        // Still fetch from network to refresh
      }

      const res = await api.get('/conversations');
      const conversations = res.data.data.conversations;
      dispatch({ type: 'SET_CONVERSATIONS', payload: conversations });
      // Cache for next time
      AsyncStorage.setItem(CACHE_KEY_CONVERSATIONS, JSON.stringify(conversations)).catch(() => {});
    } catch (error: any) {
      // If we had cached data, don't show error
      if (state.conversations.length === 0) {
        dispatch({ type: 'SET_ERROR', payload: typeof error === 'string' ? error : 'Failed to load conversations' });
      }
      dispatch({ type: 'SET_LOADING_CONVERSATIONS', payload: false });
    }
  }, []);

  const fetchMessages = useCallback(async (conversationId: string) => {
    dispatch({ type: 'SET_LOADING_MESSAGES', payload: true });
    try {
      // Try cache first
      const cacheKey = CACHE_KEY_MESSAGES_PREFIX + conversationId;
      const cached = await AsyncStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        dispatch({ type: 'SET_MESSAGES', payload: parsed.messages });
        // Still fetch from network
      }

      const res = await api.get(`/conversations/${conversationId}/messages`, {
        params: { page: 1, limit: MESSAGES_PAGE_SIZE },
      });
      const messages = res.data.data.messages;
      const totalPages = res.data.totalPages || 1;
      dispatch({ type: 'SET_MESSAGES', payload: messages });
      dispatch({
        type: 'PREPEND_MESSAGES',
        payload: { messages: [], hasMore: 1 < totalPages, page: 1 },
      });

      // Cache the messages
      AsyncStorage.setItem(cacheKey, JSON.stringify({
        messages,
        timestamp: Date.now(),
      })).catch(() => {});
    } catch (error: any) {
      dispatch({ type: 'SET_ERROR', payload: typeof error === 'string' ? error : 'Failed to load messages' });
      dispatch({ type: 'SET_LOADING_MESSAGES', payload: false });
    }
  }, []);

  const loadMoreMessages = useCallback(async (conversationId: string) => {
    if (state.isLoadingMore || !state.hasMoreMessages) return;
    dispatch({ type: 'SET_LOADING_MORE', payload: true });
    try {
      const nextPage = state.currentPage + 1;
      const res = await api.get(`/conversations/${conversationId}/messages`, {
        params: { page: nextPage, limit: MESSAGES_PAGE_SIZE },
      });
      const olderMessages = res.data.data.messages;
      const totalPages = res.data.totalPages || 1;
      dispatch({
        type: 'PREPEND_MESSAGES',
        payload: {
          messages: olderMessages,
          hasMore: nextPage < totalPages,
          page: nextPage,
        },
      });
    } catch (error: any) {
      dispatch({ type: 'SET_LOADING_MORE', payload: false });
    }
  }, [state.isLoadingMore, state.hasMoreMessages, state.currentPage]);

  const sendMessage = useCallback(async (content: string, messageType = 'text') => {
    if (!state.currentConversation) throw new Error('No conversation selected');
    try {
      const res = await api.post(`/conversations/${state.currentConversation._id}/messages`, {
        content,
        messageType,
      });
      const message = res.data.data.message;
      // Immediately add to local state so the sender sees it right away
      addMessageToState(message);
      return message;
    } catch (error: any) {
      throw new Error(typeof error === 'string' ? error : 'Failed to send message');
    }
  }, [state.currentConversation]);

  // Internal helper to add message and update lastMessage (used by both sendMessage and socket)
  const addMessageToState = (message: Message) => {
    dispatch({ type: 'ADD_MESSAGE', payload: message });
    const convId = message.conversationId;
    dispatch({
      type: 'UPDATE_LAST_MESSAGE',
      payload: {
        conversationId: convId,
        lastMessage: {
          content: message.messageType === 'text' ? message.content : `Sent a ${message.messageType}`,
          senderId: typeof message.senderId === 'string' ? message.senderId : message.senderId._id,
          timestamp: message.createdAt,
        },
      },
    });

    // Update message cache for this conversation
    const cacheKey = CACHE_KEY_MESSAGES_PREFIX + convId;
    AsyncStorage.getItem(cacheKey).then((cached) => {
      if (cached) {
        const parsed = JSON.parse(cached);
        parsed.messages = [...parsed.messages, message];
        parsed.timestamp = Date.now();
        AsyncStorage.setItem(cacheKey, JSON.stringify(parsed)).catch(() => {});
      }
    }).catch(() => {});

    // Update conversations cache with new lastMessage
    AsyncStorage.getItem(CACHE_KEY_CONVERSATIONS).then((cached) => {
      if (cached) {
        const convs = JSON.parse(cached);
        const idx = convs.findIndex((c: Conversation) => c._id === convId);
        if (idx !== -1) {
          convs[idx].lastMessage = {
            content: message.messageType === 'text' ? message.content : `Sent a ${message.messageType}`,
            senderId: typeof message.senderId === 'string' ? message.senderId : message.senderId._id,
            timestamp: message.createdAt,
          };
          convs[idx].updatedAt = message.createdAt;
          AsyncStorage.setItem(CACHE_KEY_CONVERSATIONS, JSON.stringify(convs)).catch(() => {});
        }
      }
    }).catch(() => {});
  };

  const setCurrentConversation = (conversation: Conversation | null) => {
    dispatch({ type: 'SET_CURRENT_CONVERSATION', payload: conversation });
  };

  const createConversation = async (participantId: string): Promise<Conversation> => {
    const res = await api.post('/conversations', { participantId });
    const conversation = res.data.data.conversation;
    dispatch({ type: 'ADD_CONVERSATION', payload: conversation });
    // Refresh cache with updated list
    const updatedList = [conversation, ...state.conversations.filter(c => c._id !== conversation._id)];
    AsyncStorage.setItem(CACHE_KEY_CONVERSATIONS, JSON.stringify(updatedList)).catch(() => {});
    return conversation;
  };

  const addMessage = (message: Message) => {
    addMessageToState(message);
  };

  return (
    <ChatContext.Provider
      value={{
        ...state,
        fetchConversations,
        fetchMessages,
        loadMoreMessages,
        sendMessage,
        setCurrentConversation,
        createConversation,
        addMessage,
      }}>
      {children}
    </ChatContext.Provider>
  );
};

export const useChat = (): ChatContextType => {
  const context = useContext(ChatContext);
  if (!context) {
    throw new Error('useChat must be used within a ChatProvider');
  }
  return context;
};

export default ChatContext;