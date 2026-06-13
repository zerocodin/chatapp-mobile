import React, { useEffect } from 'react';
import { StatusBar, Platform } from 'react-native';
import { AuthProvider } from './src/context/AuthContext';
import { ChatProvider } from './src/context/ChatContext';
import AppNavigator from './src/navigation/AppNavigator';
import { initializeBackgroundService } from './src/services/background.service';
import api from './src/config/api';

const App: React.FC = () => {
  useEffect(() => {
    // Wake up the Render server (free tier cold starts)
    api.get('/health').catch(() => {});

    // Initialize background sync service
    initializeBackgroundService();
  }, []);

  return (
    <AuthProvider>
      <ChatProvider>
        <StatusBar
          backgroundColor="#075E54"
          barStyle="light-content"
          translucent={Platform.OS === 'android'}
        />
        <AppNavigator />
      </ChatProvider>
    </AuthProvider>
  );
};

export default App;