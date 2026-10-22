import OpenAI from "openai";
import { recordOpenAISdkLog } from "@/lib/latency/trace";

let client: OpenAI | null = null;

// SDK messages/extra arguments can include request bodies, URLs and credentials.
export const openAISafeLogger = {
  error(..._messages: unknown[]) { console.error('openai_sdk_error'); },
  warn(..._messages: unknown[]) { console.warn('openai_sdk_warning'); },
  info(message: unknown) { if (typeof message === 'string') recordOpenAISdkLog(message); },
  debug(..._messages: unknown[]) {},
};

export function getOpenAIClient() {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY is not configured.");
  }
  if (!client) client = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
    logLevel: "info",
    logger: openAISafeLogger,
  });
  return client;
}

export function useMockAI() {
  return process.env.MOCK_AI === "true" || !process.env.OPENAI_API_KEY;
}
