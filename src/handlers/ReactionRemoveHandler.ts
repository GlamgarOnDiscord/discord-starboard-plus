import type { MessageReaction, User, Message } from 'discord.js';
import type { StarboardOptions, StarboardChannel } from '../types';
import { BaseHandler } from './BaseHandler';

/**
 * Handler for messageReactionRemove events.
 * Updates or removes starboard messages when reactions are removed.
 */
export class ReactionRemoveHandler extends BaseHandler {
  /**
   * Handle the messageReactionRemove event.
   */
  async handle(reaction: MessageReaction, _user: User): Promise<void> {
    try {
      const message = reaction.message as Message;

      if (!message.guild) return;
      const options = this.getOptionsForGuild(message.guild.id);

      const emojiMatch = reaction.emoji.name === options.starEmoji ||
                         reaction.emoji.toString() === options.starEmoji;
      if (!emojiMatch) {
        return;
      }

      await this.processReactionRemoval(reaction, message, options);
    } catch (error) {
      this.logger.error('Error handling reaction remove', error as Error, {
        messageId: reaction.message?.id
      });
    }
  }

  /**
   * Process reaction removal.
   */
  private async processReactionRemoval(
    reaction: MessageReaction,
    message: Message,
    options: StarboardOptions
  ): Promise<void> {

    const starboardChannel = this.validation.getStarboardChannel(
      message.guild!.id,
      options,
      this.client
    );

    if (!starboardChannel) return;

    const searchResult = await this.messageSearch.findStarboardMessage(
      starboardChannel,
      message.id,
      options.maxSearchDepth
    );

    if (!searchResult.found || !searchResult.message) {
      return;
    }

    const reactionCount = await this.validation.getValidReactionCount(reaction, options);

    if (reactionCount < options.requiredReactions) {
      await this.removeFromStarboard(starboardChannel, searchResult.message);
    } else {
      await this.updateCount(searchResult.message, reactionCount, options);
    }
  }

  /**
   * Remove a message from the starboard.
   */
  private async removeFromStarboard(
    _channel: StarboardChannel,
    starboardMessage: Message
  ): Promise<void> {
    try {
      await starboardMessage.delete();

      this.logger.info('Starboard message removed due to insufficient reactions', {
        starboardId: starboardMessage.id
      });
    } catch (error) {

      if ((error as { code?: number }).code === 10008) {
        this.logger.warn('Starboard message already deleted', {
          starboardId: starboardMessage.id
        });
        return;
      }

      this.logger.error('Failed to remove starboard message', error as Error, {
        starboardId: starboardMessage.id
      });
    }
  }

  /**
   * Update the reaction count on an existing starboard message.
   */
  private async updateCount(
    starboardMessage: Message,
    reactionCount: number,
    options: StarboardOptions
  ): Promise<void> {
    if (!options.updateOnReaction) return;

    try {
      const newContent = this.embedBuilder.updateReactionCount(
        starboardMessage.content,
        reactionCount
      );

      await starboardMessage.edit({ content: newContent });

      this.logger.info('Starboard message count updated', {
        starboardId: starboardMessage.id,
        newCount: reactionCount
      });
    } catch (error) {

      if ((error as { code?: number }).code === 10008) {
        this.logger.warn('Starboard message was deleted externally', {
          starboardId: starboardMessage.id
        });
        return;
      }

      this.logger.error('Failed to update starboard count', error as Error, {
        starboardId: starboardMessage.id
      });
    }
  }
}
