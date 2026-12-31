import nodemailer, { type Transporter } from "nodemailer";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { mailAttempts } from "../config/metrics.js";

export interface MailMessage {
    to: string;
    subject: string;
    text: string;
}

export interface MailProvider {
    name: string;
    send(message: MailMessage): Promise<void>;
}

function smtpProvider(name: string, url: string): MailProvider {
    const transport: Transporter = nodemailer.createTransport(url, {
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000,
    } as never);
    return {
        name,
        async send(message) {
            await transport.sendMail({ from: env.MAIL_FROM, ...message });
        },
    };
}

const logProvider: MailProvider = {
    name: "log",
    async send(message) {
        // Message bodies contain live tokens, so never print them in production.
        if (env.isProduction) {
            logger.warn({ subject: message.subject }, "SMTP_URL is not set; email was not sent");
        } else {
            logger.info(message, "Email (not sent: SMTP_URL is not set)");
        }
    },
};

/** Tries each provider in order; throws only when all of them fail. */
export class FailoverMailer {
    constructor(private readonly providers: MailProvider[]) {}

    async send(message: MailMessage) {
        const errors: unknown[] = [];
        for (const provider of this.providers) {
            try {
                await provider.send(message);
                mailAttempts.inc({ provider: provider.name, outcome: "ok" });
                return;
            } catch (error) {
                mailAttempts.inc({ provider: provider.name, outcome: "error" });
                logger.warn({ err: error, provider: provider.name }, "Email provider failed");
                errors.push(error);
            }
        }
        throw new AggregateError(errors, "All email providers failed");
    }
}

export const mailer = new FailoverMailer(
    env.SMTP_URL
        ? [
              smtpProvider("primary", env.SMTP_URL),
              ...(env.SMTP_FALLBACK_URL ? [smtpProvider("fallback", env.SMTP_FALLBACK_URL)] : []),
          ]
        : [logProvider]
);
