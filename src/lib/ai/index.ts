import { geminiProvider } from "./gemini";
import type { AiProvider } from "./types";

// To change AI provider later, return a different provider here.
export function getProvider(): AiProvider {
  return geminiProvider;
}