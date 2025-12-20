import type {
  GuildConfigManager as IGuildConfigManager,
  StarboardOptions,
  Snowflake
} from '../types';
import { ConfigValidator } from '../utils/ConfigValidator';
import { Logger } from '../utils/Logger';

/**
 * Manages per-guild configuration for the Starboard system.
 * Allows different servers to have different starboard settings.
 */
export class GuildConfigManager implements IGuildConfigManager {
  private readonly configs: Map<Snowflake, StarboardOptions>;
  private readonly defaultOptions: StarboardOptions;
  private readonly logger: Logger;

  constructor(defaultOptions: StarboardOptions, logger: Logger) {
    this.configs = new Map();
    this.defaultOptions = defaultOptions;
    this.logger = logger;
  }

  /**
   * Set or update configuration for a specific guild.
   * Merges with existing config if present, otherwise uses defaults.
   */
  setGuildConfig(guildId: Snowflake, options: Partial<StarboardOptions>): void {
    const existingConfig = this.configs.get(guildId) ?? this.defaultOptions;

    try {
      const mergedConfig = ConfigValidator.merge(existingConfig, options);
      this.configs.set(guildId, mergedConfig);

      this.logger.success('Guild configuration updated', {
        guildId,
        starboardChannel: mergedConfig.starboardChannelID
      });
    } catch (error) {
      this.logger.error('Failed to set guild configuration', error as Error, { guildId });
      throw error;
    }
  }

  /**
   * Get configuration for a specific guild.
   * Returns guild-specific config if set, otherwise default options.
   */
  getGuildConfig(guildId: Snowflake): StarboardOptions {
    return this.configs.get(guildId) ?? this.defaultOptions;
  }

  /**
   * Check if a guild has custom configuration.
   */
  hasGuildConfig(guildId: Snowflake): boolean {
    return this.configs.has(guildId);
  }

  /**
   * Remove custom configuration for a guild.
   * The guild will fall back to default options.
   */
  removeGuildConfig(guildId: Snowflake): boolean {
    const existed = this.configs.delete(guildId);

    if (existed) {
      this.logger.info('Guild configuration removed', { guildId });
    }

    return existed;
  }

  /**
   * Get the default options.
   */
  getDefaultOptions(): StarboardOptions {
    return { ...this.defaultOptions };
  }

  /**
   * Update the default options.
   * Affects all guilds without custom configuration.
   */
  setDefaultOptions(options: Partial<StarboardOptions>): void {
    const merged = ConfigValidator.merge(this.defaultOptions, options);
    Object.assign(this.defaultOptions, merged);

    this.logger.info('Default options updated');
  }

  /**
   * Get all guilds with custom configuration.
   */
  getConfiguredGuilds(): Snowflake[] {
    return Array.from(this.configs.keys());
  }

  /**
   * Get total number of configured guilds.
   */
  getConfiguredGuildCount(): number {
    return this.configs.size;
  }

  /**
   * Clear all guild-specific configurations.
   */
  clearAllConfigs(): void {
    const count = this.configs.size;
    this.configs.clear();

    this.logger.info('All guild configurations cleared', { count });
  }
}
