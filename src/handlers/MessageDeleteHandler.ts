import type { Message } from 'discord.js';
import type { StarboardOptions } from '../types';
import { BaseHandler } from './BaseHandler';

/**
 * Handler for messageDelete events.
 * Removes starboard messages when the original message is deleted.
 */
export class MessageDeleteHandler extends BaseHandler {
  /**
   * Handle the messageDelete event.
   */
  async handle(message: Message): Promise<void> {
    try {

      if (!message.guild) return;

      const options = this.getOptionsForGuild(message.guild.id);

      await this.processMessageDeletion(message, options);
    } catch (error) {
      this.logger.error('Error handling message delete', error as Error, {
        messageId: message.id
      });
    }
  }

  /**
   * Process message deletion.
   */
  private async processMessageDeletion(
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

    try {
      await searchResult.message.delete();

      this.logger.info('Original message deleted - removing starboard entry', {
        originalId: message.id,
        starboardId: searchResult.message.id
      });
    } catch (error) {

      if ((error as { code?: number }).code === 10008) {
        this.logger.warn('Starboard message already deleted', {
          starboardId: searchResult.message.id
        });
        return;
      }

      this.logger.error('Failed to delete starboard message', error as Error, {
        originalId: message.id,
        starboardId: searchResult.message.id
      });
    }
  }
}
