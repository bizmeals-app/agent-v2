import { ExecutiveAgentId } from './aiExecutiveTeam';

export interface SpeakingMessageRef {
  id: string;
  agentId?: ExecutiveAgentId | string;
}

/**
 * Resolves which executive agent ID is currently voicing audio based on
 * the active speakingMessageId (chat message ID or `sample_<agentId>`).
 */
export function resolveSpeakingAgentId(
  speakingMessageId: string | null | undefined,
  messages: ReadonlyArray<SpeakingMessageRef>,
  fallbackAgentId?: ExecutiveAgentId | string | null
): string | null {
  if (!speakingMessageId) return null;

  if (speakingMessageId.startsWith('sample_')) {
    const sampleAgentId = speakingMessageId.slice('sample_'.length).trim();
    return sampleAgentId || null;
  }

  const matched = messages.find((m) => m.id === speakingMessageId);
  if (matched) {
    return matched.agentId || fallbackAgentId || null;
  }

  return fallbackAgentId || null;
}
