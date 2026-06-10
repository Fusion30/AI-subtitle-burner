import fs from 'node:fs';
import { AUDIO_MODEL, AUDIO_RESPONSE_FORMAT, openai } from '../config/openaiConfig.js';

/**
 * Handles audio transcription through the OpenAI API.
 *
 * This service builds the transcription request, applies model-specific
 * options such as timestamp granularity, logs request metadata, and sends
 * the audio file stream to OpenAI.
 *
 * It does not parse the transcription response or generate subtitles.
 */

export class TranscriptionService {
  constructor({ openaiClient, model, responseFormat, apiKey }) {
    this.openaiClient = openaiClient;
    this.model = model;
    this.responseFormat = responseFormat;
    this.apiKey = apiKey;
  }

  isConfigured() {
    return Boolean(this.apiKey);
  }

  buildRequest(filePath) {
    const transcriptionRequest = {
      file: fs.createReadStream(filePath),
      model: this.model,
      response_format: this.responseFormat,
    };

    if (this.model === 'whisper-1' && this.responseFormat === 'verbose_json') {
      transcriptionRequest.timestamp_granularities = ['word', 'segment'];
    }

    return transcriptionRequest;
  }

  logRequest(request) {
    console.log('Sending transcription request:', {
      model: request.model,
      response_format: request.response_format,
      timestamp_granularities: request.timestamp_granularities,
    });
  }

  async transcribe(filePath) {
    const request = this.buildRequest(filePath);

    this.logRequest(request);

    return this.openaiClient.audio.transcriptions.create(request);
  }
}

export const transcriptionService = new TranscriptionService({
  openaiClient: openai,
  model: AUDIO_MODEL,
  responseFormat: AUDIO_RESPONSE_FORMAT,
  apiKey: process.env.OPENAI_API_KEY,
});
