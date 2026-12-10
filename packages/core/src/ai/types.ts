/** Provider-agnostic AI types. Keys never appear here: transports resolve them natively. */
export type AiProviderKind = 'studyquest' | 'openai' | 'anthropic' | 'gemini' | 'groq' | 'ollama' | 'lmstudio';

/** The ready-to-use AI served by the Study Quest server: no key, needs the student's account, daily quota. */
export const BUILTIN_AI_ID = 'aip_studyquest';
export const BUILTIN_AI_KIND: AiProviderKind = 'studyquest';

/** Model servers running on the student's own computer: no key required and no cost. */
export const LOCAL_AI_KINDS: readonly AiProviderKind[] = ['ollama', 'lmstudio'];
export const isLocalAiKind = (kind: string): boolean => (LOCAL_AI_KINDS as readonly string[]).includes(kind);

export interface AiMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiRequest {
  system?: string;
  messages: AiMessage[];
  maxTokens: number;
  temperature?: number;
  /** Ask for a JSON object as the whole reply (providers that support it enforce it). */
  json?: boolean;
}

export interface AiResponse {
  text: string;
  tokensIn: number;
  tokensOut: number;
  model: string;
}

export type AiErrorCode =
  | 'no_provider'
  | 'not_available'
  | 'no_key'
  | 'auth'
  | 'rate_limit'
  | 'server'
  | 'network'
  | 'timeout'
  | 'bad_request'
  | 'invalid_response'
  | 'budget'
  | 'login'
  | 'quota'
  | 'premium';

export class AiError extends Error {
  constructor(
    readonly code: AiErrorCode,
    message: string,
    readonly providerId?: string,
  ) {
    super(message);
    this.name = 'AiError';
  }
}

/** What a transport needs to know about a provider (no secrets). */
export interface AiTarget {
  providerId: string;
  kind: AiProviderKind;
  model: string;
  /** Endpoint of a local server (Ollama, LM Studio) used when no key is stored for it. */
  baseUrl?: string | null;
}

/** Performs one call against one provider. On desktop this is a native command. */
export type AiTransport = (target: AiTarget, req: AiRequest) => Promise<AiResponse>;

export const AI_ERROR_TEXT: Record<AiErrorCode, string> = {
  no_provider: 'Nenhum provedor de IA ativo. Configure um em Configurações → Inteligência artificial.',
  not_available: 'Sua própria IA (chave de API, Ollama, LM Studio) só funciona no app baixado. No navegador, use a IA do Study Quest.',
  no_key: 'A chave de API deste provedor não foi encontrada. Cadastre-a novamente.',
  auth: 'O provedor recusou a chave de API (inválida ou sem permissão).',
  rate_limit: 'Limite de uso do provedor atingido. Tente mais tarde.',
  server: 'O provedor está com instabilidade.',
  network: 'Sem conexão com o provedor de IA.',
  timeout: 'O provedor demorou demais para responder.',
  bad_request: 'O provedor recusou a solicitação (verifique o nome do modelo).',
  invalid_response: 'A resposta da IA veio em formato inválido.',
  budget: 'Limite mensal de gastos com IA atingido.',
  login: 'Entre na sua conta (menu Turmas) para usar a IA do Study Quest.',
  quota: 'Você chegou ao limite de uso de hoje da IA do Study Quest. Amanhã libera de novo.',
  premium: 'Usar sua própria IA (chave de API, Ollama, LM Studio) é um recurso do Premium. Ative a IA do Study Quest ou assine o Premium em Configurações.',
};
