import type { MessageReaction, User, Message, MessageCreateOptions } from 'discord.js';
import type { StarboardOptions, StarboardChannel } from '../types';
import type { StarboardMessageData } from '../services/EmbedBuilderService';
import { BaseHandler } from './BaseHandler';

/**
 * Handler for messageReactionAdd events.
 * Creates or updates starboard messages when reactions are added.
 */
export class ReactionAddHandler extends BaseHandler {
  /**
   * Handle the messageReactionAdd event.
   */
  async handle(reaction: MessageReaction, user: User): Promise<void> {
    try {
      const message = reaction.message as Message;

      if (!message.guild) return;
      const options = this.getOptionsForGuild(message.guild.id);

      if (!this.validation.shouldProcessReaction(reaction, user, options)) {
        return;
      }

      if (message.partial) {
        try {
          await message.fetch();
        } catch (error) {
          this.logger.error('Failed to fetch partial message', error as Error, {
            messageId: message.id
          });
          return;
        }
      }

      if (!this.validation.isMessageValid(message, options)) {
        return;
      }

      await this.processReaction(reaction, message, options);
    } catch (error) {
      this.logger.error('Error handling reaction add', error as Error, {
        messageId: reaction.message?.id
      });
    }
  }

  /**
   * Process a valid reaction.
   */
  private async processReaction(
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

    const reactionCount = await this.validation.getValidReactionCount(reaction, options);

    if (reactionCount < options.requiredReactions) {
      return;
    }

    const searchResult = await this.messageSearch.findStarboardMessage(
      starboardChannel,
      message.id,
      options.maxSearchDepth
    );

    if (searchResult.found && searchResult.message) {
      await this.updateExisting(searchResult.message, reactionCount, options);
    } else {
      await this.createNew(starboardChannel, message, reactionCount, options);
    }
  }

  /**
   * Create a new starboard message.
   */
  private async createNew(
    starboardChannel: StarboardChannel,
    message: Message,
    reactionCount: number,
    options: StarboardOptions
  ): Promise<void> {
    try {
      const embedData = this.embedBuilder.createStarboardEmbed(
        message,
        reactionCount,
        options
      ) as StarboardMessageData;

      // Build message options based on format
      const messageOptions: MessageCreateOptions = {};

      if (embedData.content) {
        messageOptions.content = embedData.content;
      }
      if (embedData.embeds.length > 0) {
        messageOptions.embeds = embedData.embeds;
      }
      if (embedData.components && embedData.components.length > 0) {
        messageOptions.components = embedData.components;
      }
      if (embedData.flags) {
        messageOptions.flags = embedData.flags;
      }

      const starboardMessage = await starboardChannel.send(messageOptions);

      this.logger.success('Message added to starboard', {
        originalId: message.id,
        starboardId: starboardMessage.id,
        reactionCount
      });
    } catch (error) {
      this.logger.error('Failed to send starboard message', error as Error, {
        originalId: message.id
      });
    }
  }

  /**
   * Update an existing starboard message.
   */
  private async updateExisting(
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

      this.logger.info('Starboard message updated', {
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

      this.logger.error('Failed to update starboard message', error as Error, {
        starboardId: starboardMessage.id
      });
    }
  }
}
