import { transcriptionService } from '../services/transcriptionService.js';
import { transcriptionCacheService } from '../services/transcriptionCacheService.js';
import { transcriptionParserService } from '../services/transcriptionParserService.js';
import { subtitleService } from '../services/subtitleService.js';
import { videoService } from '../services/videoService.js';
import { renderIndexView } from '../services/indexViewService.js';
import { toPublicUrl } from '../utils/publicUrl.js';

export const uploadAndTranscribeAudio = async (req, res) => {
  if (!req.file) {
    return await renderIndexView(res, {
      error: 'No audio file uploaded. Use form field name "audio".',
      statusCode: 400,
    });
  }

  const uploadedFile = req.file;

  console.log('Uploaded audio file:', uploadedFile);

  if (!transcriptionService.isConfigured()) {
    return await renderIndexView(res, {
      result: {
        message: 'Audio file uploaded successfully, but OpenAI transcription was skipped because OPENAI_API_KEY is not configured.',
        file: uploadedFile,
      },
    });
  }

  try {
    console.log('Checking transcription cache.');
    const cachedTranscription = await transcriptionCacheService.read(req.file.path);
    let transcriptionResponse = cachedTranscription.transcriptionResponse;

    if (transcriptionResponse) {
      console.log(`Using cached transcription response: ${cachedTranscription.cachePath}`);
    } else {
      transcriptionResponse = await transcriptionService.transcribe(req.file.path);

      console.log('Saving transcription response.');
      await transcriptionCacheService.write(cachedTranscription.cachePath, transcriptionResponse);
      console.log(`Saved transcription response: ${cachedTranscription.cachePath}`);
    }

    console.log('Transcription received.');
//=======================================================================
    console.log('Parsing begins.');

    const parsedTranscription = transcriptionParserService.parseSegments(transcriptionResponse);

    console.log('Parsing done.');
    console.log('Here is the parsed transcription:');
    console.dir(parsedTranscription, { depth: null });
//========================================================================
    console.log('Converting to .ass.');
    const ass = subtitleService.generateAss(parsedTranscription);
    console.log('Converted to .ass.');
    console.log(ass);

    console.log('Saving .ass file.');
    const subtitlePath = await subtitleService.saveAssFile(ass, uploadedFile);
    console.log(`Saved .ass file: ${subtitlePath}`);
//========================================================================
    console.log('Rendering video.');
    const videoPath = await videoService.renderVideo({
      audioFile: uploadedFile,
      subtitlePath,
    });
    console.log(`Video rendered: ${videoPath}`);

    return await renderIndexView(res, {
      result: {
        message: 'Audio file uploaded and video was rendered.',
        file: uploadedFile,
        subtitlePath,
        videoPath,
        videoUrl: toPublicUrl(videoPath),
      },
    });
  } catch (error) {
    console.error('Reel generation failed:', error);

    return await renderIndexView(res, {
      result: {
        message: 'Audio file uploaded, but reel generation failed.',
        file: uploadedFile,
      },
      error: error.message,
      statusCode: 500,
    });
  }
};
