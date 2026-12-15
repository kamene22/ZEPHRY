import { demoApi } from './demo';
import { createSupabaseApi } from './supabase';
import type { Api } from './types';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Live Supabase when configured; otherwise the clearly-labelled browser demo backend. */
export const api: Api = url && key ? createSupabaseApi(url, key) : demoApi;
export { ApiError } from './shared';
export type { Api, ProductInput, RefTable } from './types';
