import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';

/**
 * Disk cache for raw OpenAI transcription responses.
 *
 * Flow:
 * 1. Multer first saves the incoming audio file into uploads/ and adds its
 *    metadata to req.file.
 * 2. audioController asks this service whether a cached transcription already
 *    exists for req.file.path.
 * 3. This service hashes the audio file contents, then builds this cache path:
 *    outputs/transcriptions/<audioHash>.json
 * 4. read() tries to read that JSON file.
 *    - If it exists, the saved transcription response is returned.
 *    - If it does not exist, transcriptionResponse is returned as null.
 * 5. When cache is empty, TranscriptionService calls OpenAI.
 * 6. write() saves the new OpenAI response to the same hash-based JSON path.
 *
 * After this cache/transcription step, parsing can begin.
 */
export class TranscriptionCacheService {
  constructor({ outputDirectory = path.join('outputs', 'transcriptions') } = {}) {
    this.outputDirectory = outputDirectory;
  }

  async getCachePathForAudio(filePath) {
    const audioHash = await this.hashFile(filePath);
    
    return path.join(this.outputDirectory, `${audioHash}.json`);
  }
//-------------------------------------------------------------------------------
  async read(filePath) {
    const cachePath = await this.getCachePathForAudio(filePath);

    try {
      // actual cache check is this. If reading succeeds, cache exists. 
      // If it fails with ENOENT, cache does not exist.
      const cachedTranscription = await fsp.readFile(cachePath, 'utf8');

      return {
        cachePath,
        transcriptionResponse: JSON.parse(cachedTranscription),
      };
    } catch (error) {
      if (error.code === 'ENOENT') {
        return {
          cachePath,
          transcriptionResponse: null,
        };
      }

      throw error;
    }
  }
//------------------------------------------------------------------------------
  
  async write(cachePath, transcriptionResponse) {
    await fsp.mkdir(this.outputDirectory, { recursive: true });
    await fsp.writeFile(cachePath, JSON.stringify(transcriptionResponse, null, 2), 'utf8');

    return cachePath;
  }

  hashFile(filePath) {
    return new Promise((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      const stream = fs.createReadStream(filePath);

      stream.on('data', (chunk) => hash.update(chunk));
      stream.on('end', () => resolve(hash.digest('hex')));
      stream.on('error', reject);
    });
  }
}
//That creates one ready-to-use cache service object for the app.
export const transcriptionCacheService = new TranscriptionCacheService();

/**NOTES
 * Why even hash?
 * Ans - We hash so the same audio always gets the same cache filename.
 *       Example -> outputs/transcriptions/<audioHash>.json
 */
