const { Client, GatewayIntentBits, Partials } = require('discord.js');
const Starboard = require('discord-starboard-plus');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.MessageContent,
  ],
  partials: [Partials.Message, Partials.Channel, Partials.Reaction],
});

let starboard;

client.once('clientReady', () => {
  console.log(`Logged in as ${client.user.tag}`);

  starboard = new Starboard(client, {
    starboardChannelID: 'STARBOARD_CHANNEL_ID_HERE',
    requiredReactions: 1,
    starEmoji: '⭐',
    embedColor: 0xFFD700,
    useComponentsV2: true,
    jumpToMessage: true,
    showMessageDate: false

  });
});

// Per-guild config example
client.on('guildCreate', (guild) => {
  starboard.setGuildConfig(guild.id, {
    starboardChannelID: 'STARBOARD_CHANNEL_ID_HERE',
    requiredReactions: 5,
  });
});

// Cleanup
process.on('SIGINT', () => {
  starboard?.destroy();
  client.destroy();
  process.exit(0);
});

client.login('YOUR_BOT_TOKEN_HERE');
