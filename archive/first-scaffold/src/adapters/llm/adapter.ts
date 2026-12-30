import { detectLanguage } from "../../i18n/index.ts";
import type { SupportedLocale } from "../../lib/types.ts";

export type LLMProvider = "gemini" | "openai_compatible" | "longwave";

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const BUDGET_GEMINI_MODEL = "gemini-3.1-flash-lite";

const DEPRECATED_MODELS = new Set(["gemini-2.5-flash", "gemini-2.5-pro"]);
const PRICE_DOUBLING_MODELS = new Set(["gemini-3.8-flash", "gemini-3.6-flash"]);

export interface LLMMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LLMRequest {
  tenantId: string;
  messages: LLMMessage[];
  temperature?: number;
  maxOutputTokens?: number;
  preferredLocale?: SupportedLocale;
  ragContext?: string[];
}

export interface LLMResponse {
  text: string;
  provider: LLMProvider;
  model: string;
  detectedLocale: SupportedLocale;
  inputTokens: number;
  outputTokens: number;
  warnings: string[];
  mode: "live" | "demo_fallback";
}

export function resolveLLMModel(requested?: string): { model: string; warnings: string[] } {
  const warnings: string[] = [];
  const raw = (requested || process.env.LLM_MODEL || DEFAULT_GEMINI_MODEL).trim();

  if (DEPRECATED_MODELS.has(raw)) {
    warnings.push(
      `Model "${raw}" was deprecated Dec 1, 2026; auto-remapped to "${DEFAULT_GEMINI_MODEL}".`
    );
    return { model: DEFAULT_GEMINI_MODEL, warnings };
  }
  if (PRICE_DOUBLING_MODELS.has(raw)) {
    warnings.push(
      `Model "${raw}" price doubles Jan 1, 2027 ($1.50/$7.50 per 1M); avoid as default chatbot model.`
    );
  }
  return { model: raw, warnings };
}

export class LLMAdapter {
  readonly provider: LLMProvider;
  readonly baseUrl: string;
  readonly apiKey: string;
  readonly model: string;
  readonly modelWarnings: string[];

  constructor(config?: {
    provider?: LLMProvider;
    baseUrl?: string;
    apiKey?: string;
    model?: string;
  }) {
    this.provider =
      config?.provider ??
      ((process.env.LLM_PROVIDER as LLMProvider | undefined) || "gemini");
    const resolved = resolveLLMModel(config?.model);
    this.model = resolved.model;
    this.modelWarnings = resolved.warnings;

    if (this.provider === "longwave") {
      this.baseUrl =
        config?.baseUrl ?? process.env.LONGWAVE_BASE_URL ?? process.env.LLM_BASE_URL ?? "";
      this.apiKey =
        config?.apiKey ?? process.env.LONGWAVE_API_KEY ?? process.env.LLM_API_KEY ?? "";
    } else if (this.provider === "openai_compatible") {
      this.baseUrl = config?.baseUrl ?? process.env.LLM_BASE_URL ?? "https://api.openai.com/v1";
      this.apiKey = config?.apiKey ?? process.env.LLM_API_KEY ?? "";
    } else {
      this.baseUrl =
        config?.baseUrl ?? "https://generativelanguage.googleapis.com/v1beta";
      this.apiKey =
        config?.apiKey ?? process.env.GEMINI_API_KEY ?? process.env.LLM_API_KEY ?? "";
    }
  }

  async generate(req: LLMRequest): Promise<LLMResponse> {
    const lastUserMessage = [...req.messages].reverse().find((m) => m.role === "user")?.content ?? "";
    const detectedLocale = req.preferredLocale ?? detectLanguage(lastUserMessage);
    const warnings = [...this.modelWarnings];

    if (this.provider === "longwave") {
      warnings.push(
        "Longwave.run mode active: verify provider ToS before routing multi-tenant production traffic through consumer subscriptions."
      );
    }

    const ragBlock =
      req.ragContext && req.ragContext.length > 0
        ? `\n\n[Tenant Grounding Context for ${req.tenantId}]\n${req.ragContext.join("\n---\n")}`
        : "";

    const languageDirective = `Reply concisely in the customer's language (${detectedLocale}). Never leak data from another tenant.`;

    if (!this.apiKey) {
      const demoText = this.buildDemoReply(lastUserMessage, detectedLocale, req.ragContext);
      return {
        text: demoText,
        provider: this.provider,
        model: this.model,
        detectedLocale,
        inputTokens: Math.max(40, Math.ceil((lastUserMessage.length + ragBlock.length) / 4)),
        outputTokens: Math.ceil(demoText.length / 4),
        warnings: [...warnings, "No LLM API key configured; returning grounded demo reply."],
        mode: "demo_fallback",
      };
    }

    if (this.provider === "gemini") {
      const systemParts = req.messages
        .filter((m) => m.role === "system")
        .map((m) => m.content)
        .concat([languageDirective + ragBlock])
        .join("\n");

      const contents = req.messages
        .filter((m) => m.role !== "system")
        .map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.content }],
        }));

      const endpoint = `${this.baseUrl}/models/${encodeURIComponent(this.model)}:generateContent?key=${encodeURIComponent(this.apiKey)}`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemParts }] },
          contents,
          generationConfig: {
            temperature: req.temperature ?? 0.3,
            maxOutputTokens: req.maxOutputTokens ?? 400,
          },
        }),
      });
      if (!res.ok) {
        throw new Error(`Gemini API error ${res.status}: ${await res.text()}`);
      }
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      return {
        text,
        provider: this.provider,
        model: this.model,
        detectedLocale,
        inputTokens: data.usageMetadata?.promptTokenCount ?? 0,
        outputTokens: data.usageMetadata?.candidatesTokenCount ?? 0,
        warnings,
        mode: "live",
      };
    }

    // OpenAI-compatible or Longwave endpoint
    if (!this.baseUrl) {
      throw new Error("LLM_BASE_URL is required for openai_compatible/longwave provider");
    }
    const res = await fetch(`${this.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        temperature: req.temperature ?? 0.3,
        max_tokens: req.maxOutputTokens ?? 400,
        messages: [
          { role: "system", content: languageDirective + ragBlock },
          ...req.messages,
        ],
      }),
    });
    if (!res.ok) {
      throw new Error(`LLM endpoint error ${res.status}: ${await res.text()}`);
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    return {
      text: data.choices?.[0]?.message?.content ?? "",
      provider: this.provider,
      model: this.model,
      detectedLocale,
      inputTokens: data.usage?.prompt_tokens ?? 0,
      outputTokens: data.usage?.completion_tokens ?? 0,
      warnings,
      mode: "live",
    };
  }

  private buildDemoReply(prompt: string, locale: SupportedLocale, ragContext?: string[]): string {
    const contextSnippet = ragContext?.[0] ? ` (${ragContext[0].slice(0, 90)})` : "";
    if (locale === "bn") {
      return `ধন্যবাদ! আপনার বার্তা পেয়েছি: "${prompt.slice(0, 60)}"। আমাদের মেনু ও অর্ডারের তথ্য অনুযায়ী সাহায্য করছি${contextSnippet}।`;
    }
    if (locale === "hi") {
      return `धन्यवाद! हमें आपका संदेश मिला: "${prompt.slice(0, 60)}"। हमारे कैटलॉग के अनुसार आपकी सहायता कर रहे हैं${contextSnippet}।`;
    }
    if (locale === "hinglish") {
      return `Thanks bhai! Aapka message mil gaya: "${prompt.slice(0, 60)}". Hum turant menu & delivery check karke batate hain${contextSnippet}.`;
    }
    return `Thanks for reaching out! We received: "${prompt.slice(0, 60)}". I'd be happy to help you place an order or answer questions${contextSnippet}.`;
  }
}
