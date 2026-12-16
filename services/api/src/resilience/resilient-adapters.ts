import {
  DependencyResilience,
} from "./dependency-resilience";

export interface EmailMessage {
  recipient: string;
  subject: string;
  body: string;
}

export interface EmailResult {
  delivered: boolean;
  message: string;
}

export interface AssistantResult {
  answer: string;
  available: boolean;
  sources: string[];
}

export type EmailProvider = (
  message: EmailMessage,
  signal: AbortSignal
) => Promise<EmailResult>;

export type AssistantProvider = (
  prompt: string,
  signal: AbortSignal
) => Promise<AssistantResult>;

export class ResilientEmailAdapter {
  readonly resilience =
    new DependencyResilience({
      dependency: "external-email",
      timeoutMs: 1000,
      failureThreshold: 2,
      cooldownMs: 5000,
    });

  constructor(
    private readonly provider: EmailProvider
  ) {}

  async send(message: EmailMessage) {
    if (
      !message.recipient.trim() ||
      !message.subject.trim() ||
      !message.body.trim()
    ) {
      throw new Error(
        "Invalid email message"
      );
    }

    return this.resilience.execute(
      async (signal) => {
        const result = await this.provider(
          message,
          signal
        );

        if (!result.delivered) {
          throw new Error(
            "EMAIL_DELIVERY_FAILED"
          );
        }

        return result;
      },

      (): EmailResult => ({
        delivered: false,
        message:
          "Email delivery unavailable. " +
          "Delivery is not confirmed. " +
          "Review before retrying.",
      })
    );
  }
}

export class ResilientAssistantAdapter {
  readonly resilience =
    new DependencyResilience({
      dependency: "ai-provider",
      timeoutMs: 1500,
      failureThreshold: 2,
      cooldownMs: 5000,
    });

  constructor(
    private readonly provider:
      AssistantProvider
  ) {}

  async ask(prompt: string) {
    if (
      !prompt.trim() ||
      prompt.length > 10000
    ) {
      throw new Error(
        "Invalid assistant prompt"
      );
    }

    return this.resilience.execute(
      async (signal) => {
        const result = await this.provider(
          prompt,
          signal
        );

        if (
          !result.available ||
          !result.answer.trim()
        ) {
          throw new Error(
            "AI_PROVIDER_UNAVAILABLE"
          );
        }

        return result;
      },

      (): AssistantResult => ({
        answer:
          "The AI assistant is temporarily " +
          "unavailable. Continue using " +
          "WorkSphere project and task features.",
        available: false,
        sources: [],
      })
    );
  }
}