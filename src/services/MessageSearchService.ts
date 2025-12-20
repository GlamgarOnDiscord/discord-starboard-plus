import type {
  Message,
  Snowflake,
  StarboardChannel,
  MessageSearchResult,
  MessageSearchService as IMessageSearchService
} from '../types';
import { Logger } from '../utils/Logger';

/**
 * Service for searching starboard messages.
 *
 * IMPROVEMENT: Implements paginated search to overcome the 100-message limit.
 * The original code only searched the last 100 messages which caused issues
 * when the starboard channel grew beyond 100 messages.
 */
export class MessageSearchService implements IMessageSearchService {
  private readonly logger: Logger;

  constructor(logger: Logger) {
    this.logger = logger;
  }

  /**
   * Find an existing starboard message for a given original message.
   *
   * IMPROVEMENT: Uses pagination to search beyond 100 messages.
   * Also uses message ID in embed footer for reliable matching
   * instead of fragile URL string comparison.
   *
   * @param channel - The starboard channel to search in
   * @param originalMessageId - The ID of the original message
   * @param maxSearchDepth - Maximum number of messages to search (default: 500)
   */
  async findStarboardMessage(
    channel: StarboardChannel,
    originalMessageId: Snowflake,
    maxSearchDepth: number = 500
  ): Promise<MessageSearchResult> {
    let lastMessageId: Snowflake | undefined;
    let searchedCount = 0;

    while (searchedCount < maxSearchDepth) {
      try {
        const fetchOptions: { limit: number; before?: Snowflake } = {
          limit: 100
        };

        if (lastMessageId) {
          fetchOptions.before = lastMessageId;
        }

        const messages = await channel.messages.fetch(fetchOptions);

        if (messages.size === 0) {
          break;
        }

        // Search for matching message using ID in footer (more reliable)
        const foundMessage = this.findByFooterId(messages, originalMessageId);

        if (foundMessage) {
          this.logger.info('Found existing starboard message', {
            starboardMessageId: foundMessage.id,
            originalMessageId,
            searchedCount: searchedCount + messages.size
          });

          return {
            found: true,
            message: foundMessage,
            searchedCount: searchedCount + messages.size
          };
        }

        // Also check using URL fallback for backward compatibility
        const foundByUrl = this.findByMessageUrl(messages, originalMessageId);

        if (foundByUrl) {
          this.logger.info('Found existing starboard message (via URL)', {
            starboardMessageId: foundByUrl.id,
            originalMessageId,
            searchedCount: searchedCount + messages.size
          });

          return {
            found: true,
            message: foundByUrl,
            searchedCount: searchedCount + messages.size
          };
        }

        // Update for next iteration
        lastMessageId = messages.last()?.id;
        searchedCount += messages.size;

        // If we got less than 100, we've reached the end
        if (messages.size < 100) {
          break;
        }
      } catch (error) {
        this.logger.error('Error searching messages', error as Error, {
          channelId: channel.id,
          searchedCount
        });
        break;
      }
    }

    return {
      found: false,
      message: null,
      searchedCount
    };
  }

  /**
   * Find message by ID stored in embed footer.
   * This is the preferred method as it's more reliable.
   */
  private findByFooterId(
    messages: Map<Snowflake, Message>,
    originalMessageId: Snowflake
  ): Message | undefined {
    for (const message of messages.values()) {
      const embed = message.embeds[0];
      if (!embed) continue;

      // Check footer for message ID
      const footerText = embed.footer?.text;
      if (footerText?.includes(originalMessageId)) {
        return message;
      }
    }

    return undefined;
  }

  /**
   * Find message by URL in embed field.
   * Fallback for backward compatibility with old starboard messages.
   */
  private findByMessageUrl(
    messages: Map<Snowflake, Message>,
    originalMessageId: Snowflake
  ): Message | undefined {
    for (const message of messages.values()) {
      const embed = message.embeds[0];
      if (!embed) continue;

      // Check fields for message URL containing the ID
      for (const field of embed.fields ?? []) {
        if (field.value?.includes(originalMessageId)) {
          return message;
        }
      }

      // Also check description for URL
      if (embed.description?.includes(originalMessageId)) {
        return message;
      }
    }

    return undefined;
  }

  /**
   * Delete a starboard message by its ID.
   */
  async deleteStarboardMessage(
    channel: StarboardChannel,
    messageId: Snowflake
  ): Promise<boolean> {
    try {
      const message = await channel.messages.fetch(messageId);
      await message.delete();

      this.logger.info('Starboard message deleted', { messageId });
      return true;
    } catch (error) {
      // Handle "Unknown Message" error (message already deleted)
      if ((error as { code?: number }).code === 10008) {
        this.logger.warn('Starboard message already deleted', { messageId });
        return true;
      }

      this.logger.error('Failed to delete starboard message', error as Error, {
        messageId
      });
      return false;
    }
  }
}
