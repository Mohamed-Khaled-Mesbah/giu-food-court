import { randomUUID } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const memory = new Map<string, string>();
const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    if (Platform.OS === 'web') return memory.get(key) ?? null;
    return SecureStore.getItemAsync(key, options);
  },

  async setItem(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') {
      memory.set(key, value);
      return;
    }
    await SecureStore.setItemAsync(key, value, options);
  },

  async removeItem(key: string): Promise<void> {
    if (Platform.OS === 'web') {
      memory.delete(key);
      return;
    }
    await SecureStore.deleteItemAsync(key, options);
  },
};

type SessionParts = { generation: string; count: number };
const sessionOperations = new Map<string, Promise<void>>();

function withSessionStorage<T>(key: string, operation: () => Promise<T>): Promise<T> {
  const result = (sessionOperations.get(key) ?? Promise.resolve()).then(operation);
  const finished = result.then(() => undefined, () => undefined);
  sessionOperations.set(key, finished);
  void finished.then(() => {
    if (sessionOperations.get(key) === finished) sessionOperations.delete(key);
  });
  return result;
}

async function getParts(key: string): Promise<SessionParts | null> {
  const value = await secureStorage.getItem(key);
  if (value === null) return null;

  try {
    const parts: SessionParts = JSON.parse(value);
    if (!parts || typeof parts.generation !== 'string' || !Number.isSafeInteger(parts.count) || parts.count < 1) return null;
    return parts;
  } catch {
    return null;
  }
}

function partKeys(key: string, parts: SessionParts) {
  return Array.from({ length: parts.count }, (_, index) => `${key}.${parts.generation}.${index}`);
}

async function removeParts(keys: string[]) {
  await Promise.allSettled(keys.map((key) => secureStorage.removeItem(key)));
}

export const sessionStorage = {
  getItem(key: string): Promise<string | null> {
    return withSessionStorage(key, async () => {
      const parts = await getParts(key);
      if (!parts) return null;

      const chunks = await Promise.all(partKeys(key, parts).map((part) => secureStorage.getItem(part)));
      return chunks.includes(null) ? null : chunks.join('');
    });
  },

  setItem(key: string, value: string): Promise<void> {
    return withSessionStorage(key, async () => {
      const previous = await getParts(key);
      // Keep each UTF-8 value under the size limit of older iOS Keychain versions.
      const chunks = value.match(/[\s\S]{1,450}/gu) ?? [''];
      const parts = { generation: randomUUID(), count: chunks.length };
      const keys = partKeys(key, parts);

      try {
        const writes = await Promise.allSettled(keys.map((part, index) => secureStorage.setItem(part, chunks[index])));
        const failure = writes.find((write) => write.status === 'rejected');
        if (failure) throw failure.reason;
        // Publish the new session after every part has been written successfully.
        await secureStorage.setItem(key, JSON.stringify(parts));
      } catch (error) {
        await removeParts(keys);
        throw error;
      }

      if (previous) await removeParts(partKeys(key, previous));
    });
  },

  removeItem(key: string): Promise<void> {
    return withSessionStorage(key, async () => {
      const parts = await getParts(key);
      await secureStorage.removeItem(key);
      if (parts) await removeParts(partKeys(key, parts));
    });
  },
};
