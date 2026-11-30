import * as config from '../config.js';
import { loadSupabaseModule, SUPABASE_CLIENT_LOAD_TIMEOUT_MS, SUPABASE_MODULE_URL } from './supabase-loader.v3.4.3.1.mjs';

export { SUPABASE_CLIENT_LOAD_TIMEOUT_MS, SUPABASE_MODULE_URL };

/**
 * Contratto Chrono Flow 2.9.4:
 * - SUPABASE_URL
 * - SUPABASE_PUBLISHABLE_KEY
 */
export function readSupabaseConfig(source = config) {
  const rawUrl = source?.SUPABASE_URL;
  const rawPublishableKey = source?.SUPABASE_PUBLISHABLE_KEY;
  return {
    url: typeof rawUrl === 'string' ? rawUrl.trim().replace(/\/$/, '') : '',
    publishableKey: typeof rawPublishableKey === 'string' ? rawPublishableKey.trim() : ''
  };
}

function isUsableConfig({ url, publishableKey }) {
  return /^https:\/\/[^\s/]+\.supabase\.co$/i.test(url)
    && publishableKey.length > 0;
}

export function hasSupabaseConfig(source = config) {
  return isUsableConfig(readSupabaseConfig(source));
}

export function createConfiguredSupabaseClient(source = config, factory) {
  const normalized = readSupabaseConfig(source);
  if (!isUsableConfig(normalized) || typeof factory !== 'function') return null;
  return factory(normalized.url, normalized.publishableKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  });
}

let clientPromise = null;

export async function getConfiguredSupabaseClient(source = config, {
  importer = (url) => import(url),
  timeoutMs = SUPABASE_CLIENT_LOAD_TIMEOUT_MS
} = {}) {
  if (!hasSupabaseConfig(source)) return null;
  if (!clientPromise) {
    clientPromise = loadSupabaseModule({ importer, timeoutMs, url: SUPABASE_MODULE_URL })
      .then((module) => {
        if (typeof module?.createClient !== 'function') throw new Error('Il modulo Supabase non espone createClient.');
        return createConfiguredSupabaseClient(source, module.createClient);
      })
      .catch((error) => {
        clientPromise = null;
        throw error;
      });
  }
  return clientPromise;
}

export function resetSupabaseClientForTests() {
  clientPromise = null;
}
