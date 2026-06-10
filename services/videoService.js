import fs from 'node:fs/promises';
import path from 'node:path';
import ffmpeg from 'fluent-ffmpeg';

if (process.env.FFMPEG_PATH) {
  ffmpeg.setFfmpegPath(process.env.FFMPEG_PATH);
}

if (process.env.FFPROBE_PATH) {
  ffmpeg.setFfprobePath(process.env.FFPROBE_PATH);
}

export class VideoService {
  constructor({
    backgroundImagePath = path.join('Assets', 'download.jpg'),
    outputDirectory = path.join('outputs', 'videos'),
  } = {}) {
    this.backgroundImagePath = backgroundImagePath;
    this.outputDirectory = outputDirectory;
  }

  async renderVideo({ audioFile, subtitlePath }) {
    await fs.mkdir(this.outputDirectory, { recursive: true });

    const audioBaseName = path.basename(audioFile.filename, path.extname(audioFile.filename));
    const outputPath = path.join(this.outputDirectory, `${audioBaseName}.mp4`);
    const normalizedSubtitlePath = subtitlePath.replace(/\\/g, '/');

    return new Promise((resolve, reject) => {
      ffmpeg()
        .input(this.backgroundImagePath)
        .inputOptions(['-loop 1'])
        .input(audioFile.path)
        .videoFilters([
          {
            filter: 'scale',
            options: '1080:1920:force_original_aspect_ratio=decrease',
          },
          {
            filter: 'pad',
            options: '1080:1920:(ow-iw)/2:(oh-ih)/2',
          },
          {
            filter: 'subtitles',
            options: normalizedSubtitlePath,
          },
        ])
        .outputOptions([
          '-y',
          '-c:v libx264',
          '-preset veryfast',
          '-c:a aac',
          '-b:a 192k',
          '-pix_fmt yuv420p',
          '-shortest',
          '-movflags +faststart',
        ])
        .output(outputPath)
        .on('start', (commandLine) => {
          console.log('FFmpeg command:', commandLine);
        })
        .on('codecData', (data) => {
          console.log('FFmpeg input duration:', data.duration);
        })
        .on('progress', (progress) => {
          console.log('FFmpeg progress:', {
            percent: progress.percent,
            timemark: progress.timemark,
          });
        })
        .on('end', () => {
          resolve(outputPath);
        })
        .on('error', (error, stdout, stderr) => {
          console.error('FFmpeg render failed:', error.message);
          if (stdout) {
            console.error('FFmpeg stdout:', stdout);
          }
          if (stderr) {
            console.error('FFmpeg stderr:', stderr);
          }

          reject(error);
        })
        .run();
    });
  }
}

export const videoService = new VideoService();


/**
 * Common FFmpeg video filters:

    scale: resize video
    crop: cut part of frame
    pad: add borders/space
    subtitles: burn subtitles
    drawtext: draw text directly
    overlay: place image/video on top
    fade: fade in/out
    fps: change frame rate
    rotate: rotate video
    transpose: rotate 90 degrees
    hflip / vflip: flip horizontally/vertically
    blur: blur video
    sharpen: sharpen video
    eq: brightness/contrast/saturation
    format: change pixel format
    trim: cut video duration
    setpts: change playback speed
    zoompan: slow zoom/pan on image
    chromakey: remove green screen
    lut: color lookup/color effects
    vignette: darken edges
    */
