/**
 * Discord Starboard Plus
 *
 * A clean, maintainable starboard system for Discord.js bots.
 * and follows clean code principles.
 *
 * @module discord-starboard-plus
 * @version 4.0.0
 */

import type { Client } from 'discord.js';
import type { StarboardOptionsInput } from './types';
import { StarboardManager } from './core/StarboardManager';

// Re-export everything from modules
export { StarboardManager } from './core/StarboardManager';
export { GuildConfigManager } from './core/GuildConfigManager';
export { ValidationService } from './services/ValidationService';
export { MessageSearchService } from './services/MessageSearchService';
export { EmbedBuilderService } from './services/EmbedBuilderService';
export { Logger } from './utils/Logger';
export { ConfigValidator } from './utils/ConfigValidator';

// Export types
export type {
  StarboardOptions,
  StarboardOptionsInput,
  StarboardEntry,
  GuildConfig,
  MessageSearchResult,
  StarboardChannel,
  StarboardEmbedResult,
  LoggerOptions,
  LogContext,
  Snowflake,
  ReactionEventHandler,
  MessageDeleteEventHandler
} from './types';

/**
 * Starboard class - Backward compatible wrapper for StarboardManager.
 *
 * This class maintains API compatibility with v2.x while providing
 * all the new features and bug fixes of v3.x.
 *
 * @example
 * ```typescript
 * import Starboard from 'discord-starboard-plus';
 *
 * const starboard = new Starboard(client, {
 *   starboardChannelID: '123456789',
 *   requiredReactions: 3,
 *   starEmoji: '\u2b50'
 * });
 *
 * // Per-guild configuration
 * starboard.setGuildConfig('987654321', {
 *   starboardChannelID: '111222333',
 *   requiredReactions: 5
 * });
 * ```
 */
export class Starboard extends StarboardManager {
  constructor(client: Client, options: StarboardOptionsInput) {
    super(client, options);
  }
}

// Default export for compatibility with both CommonJS and ESM
export default Starboard;
