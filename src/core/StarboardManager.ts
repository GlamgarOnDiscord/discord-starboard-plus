import type {
  Client,
  MessageReaction,
  PartialMessageReaction,
  User,
  PartialUser,
  Message,
  PartialMessage
} from 'discord.js';
import type {
  StarboardOptions,
  StarboardOptionsInput,
  BoundHandlers,
  Snowflake
} from '../types';
import { ConfigValidator } from '../utils/ConfigValidator';
import { Logger } from '../utils/Logger';
import { GuildConfigManager } from './GuildConfigManager';
import { ValidationService } from '../services/ValidationService';
import { MessageSearchService } from '../services/MessageSearchService';
import { EmbedBuilderService } from '../services/EmbedBuilderService';
import { ReactionAddHandler } from '../handlers/ReactionAddHandler';
import { ReactionRemoveHandler } from '../handlers/ReactionRemoveHandler';
import { MessageDeleteHandler } from '../handlers/MessageDeleteHandler';
import type { HandlerDependencies } from '../handlers/BaseHandler';

/**
 * Main orchestrator for the Starboard system.
 *
 * Implements clean architecture principles:
 * - Dependency injection for all services
 * - Proper event listener management (no memory leaks)
 * - Per-guild configuration support
 */
export class StarboardManager {
  private readonly client: Client;
  private readonly logger: Logger;
  private readonly guildConfig: GuildConfigManager;
  private readonly validation: ValidationService;
  private readonly messageSearch: MessageSearchService;
  private readonly embedBuilder: EmbedBuilderService;

  private readonly handlers: {
    reactionAdd: ReactionAddHandler;
    reactionRemove: ReactionRemoveHandler;
    messageDelete: MessageDeleteHandler;
  };

  /**
   * Bound event handlers stored for proper cleanup.
   */
  private readonly boundHandlers: BoundHandlers;

  private isDestroyed = false;

  /**
   * Create a new StarboardManager instance.
   *
   * @param client - Discord.js Client instance
   * @param options - Starboard configuration options
   * @throws Error if client is missing or options are invalid
   */
  constructor(client: Client, options: StarboardOptionsInput) {
    if (!client) {
      throw new Error('Discord client is required');
    }

    // Validate and normalize options
    const normalizedOptions = ConfigValidator.validateAndNormalize(options);

    this.client = client;

    // Initialize services
    this.logger = new Logger({
      enabled: normalizedOptions.logActions,
      prefix: 'Starboard'
    });

    this.guildConfig = new GuildConfigManager(normalizedOptions, this.logger);
    this.validation = new ValidationService(this.logger);
    this.messageSearch = new MessageSearchService(this.logger);
    this.embedBuilder = new EmbedBuilderService();

    // Initialize handlers
    this.handlers = this.createHandlers();

    // Create bound handlers for proper cleanup
    // Note: Discord.js event handlers receive partial types that we need to handle
    this.boundHandlers = {
      reactionAdd: (r, u) => this.handleReactionAdd(r, u),
      reactionRemove: (r, u) => this.handleReactionRemove(r, u),
      messageDelete: (m) => this.handleMessageDelete(m)
    };

    // Attach event listeners
    this.attachListeners();

    this.logger.success('Starboard system initialized');
  }

  /**
   * Create handler instances with injected dependencies.
   */
  private createHandlers(): {
    reactionAdd: ReactionAddHandler;
    reactionRemove: ReactionRemoveHandler;
    messageDelete: MessageDeleteHandler;
  } {
    const dependencies: HandlerDependencies = {
      client: this.client,
      logger: this.logger,
      guildConfig: this.guildConfig,
      validation: this.validation,
      messageSearch: this.messageSearch,
      embedBuilder: this.embedBuilder
    };

    return {
      reactionAdd: new ReactionAddHandler(dependencies),
      reactionRemove: new ReactionRemoveHandler(dependencies),
      messageDelete: new MessageDeleteHandler(dependencies)
    };
  }

  /**
   * Attach event listeners to the client.
   */
  private attachListeners(): void {
    this.logger.info('Initializing event listeners...');

    this.client.on('messageReactionAdd', this.boundHandlers.reactionAdd);
    this.client.on('messageReactionRemove', this.boundHandlers.reactionRemove);
    this.client.on('messageDelete', this.boundHandlers.messageDelete);

    this.logger.success('Event listeners attached');
  }

  /**
   * Wrapper for reaction add handler.
   * Handles partial reactions by fetching the full reaction if needed.
   */
  private async handleReactionAdd(
    reaction: MessageReaction | PartialMessageReaction,
    user: User | PartialUser
  ): Promise<void> {
    if (this.isDestroyed) return;

    const fullReaction = reaction.partial
      ? await reaction.fetch().catch(() => null)
      : reaction;
    if (!fullReaction) return;

    const fullUser = user.partial
      ? await user.fetch().catch(() => null)
      : user;
    if (!fullUser) return;

    return this.handlers.reactionAdd.handle(fullReaction, fullUser);
  }

  /**
   * Wrapper for reaction remove handler.
   * Handles partial reactions by fetching the full reaction if needed.
   */
  private async handleReactionRemove(
    reaction: MessageReaction | PartialMessageReaction,
    user: User | PartialUser
  ): Promise<void> {
    if (this.isDestroyed) return;

    // Fetch partial reaction if needed
    const fullReaction = reaction.partial
      ? await reaction.fetch().catch(() => null)
      : reaction;
    if (!fullReaction) return;

    // Fetch partial user if needed
    const fullUser = user.partial
      ? await user.fetch().catch(() => null)
      : user;
    if (!fullUser) return;

    return this.handlers.reactionRemove.handle(fullReaction, fullUser);
  }

  /**
   * Wrapper for message delete handler.
   * Handles partial messages - note: deleted messages may not be fetchable.
   */
  private async handleMessageDelete(
    message: Message | PartialMessage
  ): Promise<void> {
    if (this.isDestroyed) return;

    // For deleted messages, we may not be able to fetch the full message
    // But we still have the message ID which is what we need
    return this.handlers.messageDelete.handle(message as Message);
  }

  /**
   * Clean up event listeners and destroy the instance.
   * FIX: This method properly removes event listeners, fixing the memory leak.
   */
  destroy(): void {
    if (this.isDestroyed) {
      this.logger.warn('StarboardManager already destroyed');
      return;
    }

    this.client.off('messageReactionAdd', this.boundHandlers.reactionAdd);
    this.client.off('messageReactionRemove', this.boundHandlers.reactionRemove);
    this.client.off('messageDelete', this.boundHandlers.messageDelete);

    this.isDestroyed = true;
    this.logger.info('Starboard system destroyed');
  }

  /**
   * Check if the manager has been destroyed.
   */
  isActive(): boolean {
    return !this.isDestroyed;
  }

  // =========================================================================
  // Public API for per-guild configuration
  // =========================================================================

  /**
   * Set configuration for a specific guild.
   *
   * @param guildId - The guild ID
   * @param options - Partial options to merge with defaults
   */
  setGuildConfig(guildId: Snowflake, options: Partial<StarboardOptions>): void {
    this.guildConfig.setGuildConfig(guildId, options);
  }

  /**
   * Get configuration for a specific guild.
   *
   * @param guildId - The guild ID
   * @returns The guild's configuration (or defaults if not set)
   */
  getGuildConfig(guildId: Snowflake): StarboardOptions {
    return this.guildConfig.getGuildConfig(guildId);
  }

  /**
   * Check if a guild has custom configuration.
   *
   * @param guildId - The guild ID
   */
  hasGuildConfig(guildId: Snowflake): boolean {
    return this.guildConfig.hasGuildConfig(guildId);
  }

  /**
   * Remove custom configuration for a guild.
   *
   * @param guildId - The guild ID
   * @returns true if config was removed, false if it didn't exist
   */
  removeGuildConfig(guildId: Snowflake): boolean {
    return this.guildConfig.removeGuildConfig(guildId);
  }

  /**
   * Get the default options used for guilds without custom config.
   */
  getDefaultOptions(): StarboardOptions {
    return this.guildConfig.getDefaultOptions();
  }

  /**
   * Update the default options.
   * Affects all guilds without custom configuration.
   *
   * @param options - Partial options to merge with current defaults
   */
  updateDefaultOptions(options: Partial<StarboardOptions>): void {
    this.guildConfig.setDefaultOptions(options);
  }

  /**
   * Get list of guilds with custom configuration.
   */
  getConfiguredGuilds(): Snowflake[] {
    return this.guildConfig.getConfiguredGuilds();
  }

  /**
   * Get number of guilds with custom configuration.
   */
  getConfiguredGuildCount(): number {
    return this.guildConfig.getConfiguredGuildCount();
  }
}
