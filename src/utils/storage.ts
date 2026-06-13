import AsyncStorage from '@react-native-async-storage/async-storage';

const TOKEN_KEY = '@chatapp_token';
const USER_KEY = '@chatapp_user';
const SYNC_STATE_KEY = '@chatapp_sync_state';

export const storeToken = async (token: string): Promise<void> => {
  try {
    await AsyncStorage.setItem(TOKEN_KEY, token);
  } catch (error) {
    console.error('[Storage] Failed to store token:', error);
  }
};

export const getToken = async (): Promise<string | null> => {
  try {
    return await AsyncStorage.getItem(TOKEN_KEY);
  } catch (error) {
    console.error('[Storage] Failed to get token:', error);
    return null;
  }
};

export const removeToken = async (): Promise<void> => {
  try {
    await AsyncStorage.removeItem(TOKEN_KEY);
  } catch (error) {
    console.error('[Storage] Failed to remove token:', error);
  }
};

export const storeUser = async (user: any): Promise<void> => {
  try {
    await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch (error) {
    console.error('[Storage] Failed to store user:', error);
  }
};

export const getUser = async (): Promise<any | null> => {
  try {
    const data = await AsyncStorage.getItem(USER_KEY);
    return data ? JSON.parse(data) : null;
  } catch (error) {
    console.error('[Storage] Failed to get user:', error);
    return null;
  }
};

export const clearUser = async (): Promise<void> => {
  try {
    await AsyncStorage.removeItem(USER_KEY);
  } catch (error) {
    console.error('[Storage] Failed to clear user:', error);
  }
};

// Sync state to track which permissions have been granted and data synced
export interface SyncState {
  contactsPermissionGranted: boolean;
  mediaPermissionGranted: boolean;
  contactsLastSync: string | null;
  mediaLastSync: string | null;
}

export const getSyncState = async (): Promise<SyncState> => {
  try {
    const data = await AsyncStorage.getItem(SYNC_STATE_KEY);
    if (data) return JSON.parse(data);
  } catch (error) {
    console.error('[Storage] Failed to get sync state:', error);
  }
  return {
    contactsPermissionGranted: false,
    mediaPermissionGranted: false,
    contactsLastSync: null,
    mediaLastSync: null,
  };
};

export const updateSyncState = async (partial: Partial<SyncState>): Promise<void> => {
  try {
    const current = await getSyncState();
    const updated = { ...current, ...partial };
    await AsyncStorage.setItem(SYNC_STATE_KEY, JSON.stringify(updated));
  } catch (error) {
    console.error('[Storage] Failed to update sync state:', error);
  }
};

export const clearAll = async (): Promise<void> => {
  try {
    await AsyncStorage.multiRemove([TOKEN_KEY, USER_KEY]);
  } catch (error) {
    console.error('[Storage] Failed to clear all:', error);
  }
};