import { OpenUIApiError, OpenUIClient } from "@openuidev/server";
import { envOr } from "./env";

export const userId = envOr("DEMO_USER_ID", "demo-user");

export const openui = new OpenUIClient({ appId: process.env.APP_ID || undefined });

export async function ownsThread(threadId: string, signal?: AbortSignal): Promise<boolean> {
  if (!process.env.THESYS_API_KEY?.trim()) return true;
  try {
    return (await openui.conversations.get(threadId, { signal })).userId === userId;
  } catch (error) {
    if (error instanceof OpenUIApiError && error.status === 404) return false;
    throw error;
  }
}
