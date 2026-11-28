const { EmbedBuilder: BaseEmbedBuilder } = require('discord.js');

// Elke embed van de bot krijgt onderaan "Gemaakt door Basssie91".
// Heeft de embed al een footer, dan komt het erachter.
const CREDIT = 'Gemaakt door Basssie91';

class EmbedBuilder extends BaseEmbedBuilder {
  toJSON() {
    const data = super.toJSON();
    const text = data.footer?.text;
    if (!text?.includes(CREDIT)) {
      data.footer = { ...data.footer, text: text ? `${text} • ${CREDIT}` : CREDIT };
    }
    return data;
  }
}

module.exports = { EmbedBuilder };
