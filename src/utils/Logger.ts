import type { Logger as ILogger, LoggerOptions, LogContext } from '../types';

/**
 * Structured logger for the Starboard system.
 * Provides consistent logging with timestamps, prefixes, and context.
 */
export class Logger implements ILogger {
  private readonly enabled: boolean;
  private readonly prefix: string;

  constructor(options: Partial<LoggerOptions> = {}) {
    this.enabled = options.enabled !== false;
    this.prefix = options.prefix ?? 'Starboard';
  }

  /**
   * Log an informational message
   */
  info(message: string, context: LogContext = {}): void {
    this.log('INFO', '\u2139\ufe0f', message, context);
  }

  /**
   * Log a success message
   */
  success(message: string, context: LogContext = {}): void {
    this.log('SUCCESS', '\u2705', message, context);
  }

  /**
   * Log a warning message
   */
  warn(message: string, context: LogContext = {}): void {
    this.log('WARN', '\u26a0\ufe0f', message, context);
  }

  /**
   * Log an error message with optional Error object
   */
  error(message: string, error: Error | null = null, context: LogContext = {}): void {
    const errorContext: LogContext = { ...context };
    if (error) {
      errorContext.error = error.message;
      if (error.stack) {
        errorContext.stack = error.stack.split('\n')[1]?.trim();
      }
    }
    this.log('ERROR', '\u274c', message, errorContext);
  }

  /**
   * Internal logging method
   */
  private log(_level: string, emoji: string, message: string, context: LogContext): void {
    if (!this.enabled) return;

    const timestamp = new Date().toISOString();
    const contextStr = this.formatContext(context);

    console.log(`[${timestamp}] [${this.prefix}] ${emoji} ${message}${contextStr}`);
  }

  /**
   * Format context object as string
   */
  private formatContext(context: LogContext): string {
    const entries = Object.entries(context).filter(([, v]) => v !== undefined);
    if (entries.length === 0) return '';

    const formatted = entries
      .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
      .join(' ');

    return ` { ${formatted} }`;
  }
}
