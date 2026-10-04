import OpenAI from "openai";
import { recordOpenAISdkLog } from "@/lib/latency/trace";

let client: OpenAI | null = null;

export function getOpenAIClient() {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY is not configured.");
  }
  if (!client) client = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
    logLevel: "info",
    logger: {
      error: console.error.bind(console),
      warn: console.warn.bind(console),
      info(message) { recordOpenAISdkLog(message); },
      debug() {},
    },
  });
  return client;
}

export function useMockAI() {
  return process.env.MOCK_AI === "true" || !process.env.OPENAI_API_KEY;
}
