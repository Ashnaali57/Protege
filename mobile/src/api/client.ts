import AsyncStorage from '@react-native-async-storage/async-storage';
import { NativeModules, Platform } from 'react-native';

function inferDefaultBaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (envUrl) {
    return envUrl.replace(/\/+$/, '');
  }
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.location?.hostname) {
      const { hostname, origin } = window.location;
      if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
        return origin;
      }
      return `http://${hostname}:4000`;
    }
    return 'http://localhost:4000';
  }
  // In Expo Go on a physical phone over LAN, SourceCode.scriptURL looks like http://192.168.x.x:8081/...
  const scriptURL: string | undefined = NativeModules?.SourceCode?.scriptURL;
  if (scriptURL) {
    const match = scriptURL.match(/^https?:\/\/([^/:]+)(?::\d+)?/);
    const host = match?.[1];
    if (host && host !== 'localhost' && host !== '127.0.0.1' && !host.includes('exp.direct')) {
      return `http://${host}:4000`;
    }
  }
  return Platform.OS === 'android' ? 'http://10.0.2.2:4000' : 'http://localhost:4000';
}

const DEFAULT_BASE = inferDefaultBaseUrl();

export function getDefaultApiBaseUrl(): string {
  return DEFAULT_BASE;
}

const STORAGE_API_KEY = 'protege_api_base_url';
const STORAGE_ENV_SNAPSHOT_KEY = 'protege_api_env_snapshot';
const STORAGE_TOKEN_KEY = 'protege_jwt_token';

let cachedBaseUrl: string | null = null;
let cachedToken: string | null = null;

export async function getApiBaseUrl(): Promise<string> {
  if (cachedBaseUrl) return cachedBaseUrl;
  const envUrl = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '') || '';
  const prevEnv = (await AsyncStorage.getItem(STORAGE_ENV_SNAPSHOT_KEY)) || '';

  if (envUrl && envUrl !== prevEnv) {
    await AsyncStorage.setItem(STORAGE_ENV_SNAPSHOT_KEY, envUrl);
    await AsyncStorage.setItem(STORAGE_API_KEY, envUrl);
    cachedBaseUrl = envUrl;
    return envUrl;
  }

  const saved = await AsyncStorage.getItem(STORAGE_API_KEY);
  cachedBaseUrl = saved || DEFAULT_BASE;
  return cachedBaseUrl;
}

export async function resetApiBaseUrl(): Promise<string> {
  await AsyncStorage.removeItem(STORAGE_API_KEY);
  cachedBaseUrl = DEFAULT_BASE;
  return DEFAULT_BASE;
}

export async function setApiBaseUrl(url: string): Promise<void> {
  const clean = url.trim().replace(/\/+$/, '');
  cachedBaseUrl = clean || DEFAULT_BASE;
  await AsyncStorage.setItem(STORAGE_API_KEY, cachedBaseUrl);
}

export async function setAuthToken(token: string | null): Promise<void> {
  cachedToken = token;
  if (token) {
    await AsyncStorage.setItem(STORAGE_TOKEN_KEY, token);
  } else {
    await AsyncStorage.removeItem(STORAGE_TOKEN_KEY);
  }
}

export async function getAuthToken(): Promise<string | null> {
  if (cachedToken !== null) return cachedToken;
  cachedToken = await AsyncStorage.getItem(STORAGE_TOKEN_KEY);
  return cachedToken;
}

export async function apiRequest<T = any>(
  path: string,
  options: {
    method?: string;
    body?: any;
    isFormData?: boolean;
  } = {}
): Promise<T> {
  const baseUrl = await getApiBaseUrl();
  const token = await getAuthToken();

  const headers: Record<string, string> = {
    'X-Pinggy-No-Screen': 'true',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (!options.isFormData && options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method: options.method || 'GET',
      headers,
      signal: controller.signal,
      body: options.isFormData
        ? options.body
        : options.body !== undefined
        ? JSON.stringify(options.body)
        : undefined,
    });
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error(
        `Connection timed out reaching ${baseUrl}. Make sure the backend is running and Windows Firewall allows port 4000 (or use a tunnel URL).`
      );
    }
    throw new Error(
      `Cannot reach ${baseUrl} (${err?.message || 'Network error'}). Check Backend Server URL and firewall.`
    );
  } finally {
    clearTimeout(timeoutId);
  }

  const text = await response.text();
  let json: any = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { error: text || 'Unexpected server response' };
  }

  if (!response.ok) {
    const errMsg =
      json?.error ||
      (Array.isArray(json?.details) && json.details[0]?.message) ||
      `Request failed (${response.status})`;
    throw new Error(errMsg);
  }

  return json as T;
}

export async function appendPickedFile(
  formData: FormData,
  fieldName: string,
  asset: {
    uri: string;
    name: string;
    mimeType?: string;
    file?: File;
  }
) {
  if (Platform.OS === 'web' && asset.file) {
    formData.append(fieldName, asset.file, asset.name);
    return;
  }
  if (Platform.OS === 'web') {
    const res = await fetch(asset.uri);
    const blob = await res.blob();
    formData.append(fieldName, blob, asset.name);
    return;
  }
  formData.append(fieldName, {
    uri: asset.uri,
    name: asset.name,
    type: asset.mimeType || 'application/octet-stream',
  } as any);
}
