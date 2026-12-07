export type ScreenTab = 'image' | 'research' | 'atmosphere' | 'voyage';

export interface GeneratedImageItem {
  id: string;
  prompt: string;
  enhancedPrompt?: string;
  url: string;
  aspectRatio: '16:9' | '1:1' | '4:3' | '9:16';
  style: string;
  createdAt: string;
  seed: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  content: string;
  timestamp: string;
  latencyMs?: number;
  tokens?: number;
  modelUsed?: string;
}

export type GeminiModelChoice = 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';
export type ChatResponseMode = 'balanced' | 'quick' | 'deep';

export interface ChatPersona {
  id: string;
  name: string;
  roleTitle: string;
  systemInstruction: string;
  icon: string;
}

export interface UserProfile {
  id: string;
  name: string;
  callsign: string;
  baseLocation: string;
  clearanceLevel: string;
  avatarColor?: string;
  createdAt?: string;
}
