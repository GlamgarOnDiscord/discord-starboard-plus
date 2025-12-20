import type {
  Client,
  Message,
  MessageReaction,
  User,
  Snowflake,
  StarboardOptions,
  StarboardChannel,
  ValidationService as IValidationService
} from '../types';
import { ChannelType } from 'discord.js';
import { Logger } from '../utils/Logger';

/**
 * Service for validating reactions, messages, and permissions.
 * Centralizes all validation logic following SRP.
 */
export class ValidationService implements IValidationService {
  private readonly logger: Logger;

  constructor(logger: Logger) {
    this.logger = logger;
  }

  /**
   * Check if a reaction should be processed for starboard.
   *
   * FIX: Corrected the logic bug from the original code.
   * Original buggy code: `!user.bot || !this.options.ignoreBots` always returned true
   * Fixed: Properly checks if bots should be ignored
   */
  shouldProcessReaction(
    reaction: MessageReaction,
    user: User,
    options: StarboardOptions
  ): boolean {
    // Null checks
    if (!reaction || !user) {
      return false;
    }

    // Check if reaction matches configured emoji
    const emojiMatch = reaction.emoji.name === options.starEmoji ||
                       reaction.emoji.toString() === options.starEmoji;
    if (!emojiMatch) {
      return false;
    }

    // FIX: Correct logic for ignoring bot reactions
    // If ignoreBots is true AND user is a bot, reject the reaction
    if (options.ignoreBots && user.bot) {
      this.logger.info('Ignoring bot reaction', { userId: user.id });
      return false;
    }

    // Check for self-reaction (author starring their own message)
    if (options.ignoreSelf) {
      const messageAuthorId = reaction.message.author?.id;
      if (messageAuthorId === user.id) {
        this.logger.info('Ignoring self-reaction', { userId: user.id });
        return false;
      }
    }

    return true;
  }

  /**
   * Check if a message is valid for starboard processing.
   */
  isMessageValid(message: Message, options: StarboardOptions): boolean {
    // Must be in a guild
    if (!message.guild) {
      return false;
    }

    // Check ignored guilds
    if (options.ignoreGuilds.includes(message.guild.id)) {
      this.logger.info('Ignoring message from configured guild', {
        guildId: message.guild.id
      });
      return false;
    }

    // Check ignored channels
    if (options.ignoredChannels.includes(message.channel.id)) {
      this.logger.info('Ignoring message from configured channel', {
        channelId: message.channel.id
      });
      return false;
    }

    // Check NSFW setting using modern discord.js pattern
    if (!options.allowNSFW && this.isNSFWChannel(message)) {
      this.logger.info('Ignoring NSFW channel message', {
        channelId: message.channel.id
      });
      return false;
    }

    return true;
  }

  /**
   * Get the count of valid reactions (excluding bots if configured).
   *
   * FIX: Corrected the filter logic from the original code.
   * This always returned true because of incorrect boolean logic.
   */
  async getValidReactionCount(
    reaction: MessageReaction,
    options: StarboardOptions
  ): Promise<number> {
    const users = await reaction.users.fetch();

    const validUsers = users.filter(user => {
      if (options.ignoreBots) {
        return !user.bot;
      }
      return true;
    });

    return validUsers.size;
  }

  /**
   * Get the starboard channel for a guild.
   * Validates that the channel exists and is a text-based channel.
   */
  getStarboardChannel(
    guildId: Snowflake,
    options: StarboardOptions,
    client: Client
  ): StarboardChannel | null {
    const guild = client.guilds.cache.get(guildId);
    if (!guild) {
      this.logger.error('Guild not found', null, { guildId });
      return null;
    }

    const channel = guild.channels.cache.get(options.starboardChannelID);
    if (!channel) {
      this.logger.error('Starboard channel not found', null, {
        channelId: options.starboardChannelID,
        guildId
      });
      return null;
    }

    if (!this.isTextChannel(channel)) {
      this.logger.error('Starboard channel is not a text channel', null, {
        channelId: options.starboardChannelID,
        channelType: channel.type
      });
      return null;
    }

    return channel as StarboardChannel;
  }

  /**
   * Check if a channel is a text-based channel that can receive messages.
   */
  private isTextChannel(channel: { type: ChannelType }): boolean {
    return channel.type === ChannelType.GuildText ||
           channel.type === ChannelType.GuildAnnouncement;
  }

  /**
   * Check if a message is in an NSFW channel.
   */
  private isNSFWChannel(message: Message): boolean {
    const channel = message.channel;

    // Check if channel has nsfw property (text-based channels)
    if ('nsfw' in channel) {
      return channel.nsfw === true;
    }

    return false;
  }
}
