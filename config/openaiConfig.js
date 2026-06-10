import 'dotenv/config';
import OpenAI from 'openai';

export const AUDIO_MODEL = process.env.OPEN_AI_AUDIO_MODEL || 'gpt-4o-mini-transcribe';
export const AUDIO_RESPONSE_FORMAT = process.env.OPEN_AI_AUDIO_RESPONSE_FORMAT || 'verbose_json';

export const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});
