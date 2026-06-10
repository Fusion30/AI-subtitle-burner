import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { transcriptionCacheService } from './transcriptionCacheService.js';
import { toPublicUrl } from '../utils/publicUrl.js';

const isInsideDirectory = (directory, filePath) => {
  const relativePath = path.relative(directory, filePath);

  return relativePath && !relativePath.startsWith('..') && !path.isAbsolute(relativePath);
};

export class ReelLibraryService {
  constructor({
    videoDirectory = path.join('outputs', 'videos'),
    subtitleDirectory = path.join('outputs', 'subtitles'),
    uploadDirectory = 'uploads',
  } = {}) {
    this.videoDirectory = videoDirectory;
    this.subtitleDirectory = subtitleDirectory;
    this.uploadDirectory = uploadDirectory;
  }

  async listReels() {
    await fsp.mkdir(this.videoDirectory, { recursive: true });

    const entries = await fsp.readdir(this.videoDirectory, { withFileTypes: true });
    const reels = await Promise.all(
      entries
        .filter((entry) => entry.isFile() && path.extname(entry.name).toLowerCase() === '.mp4')
        .map((entry) => this.buildReel(entry.name)),
    );

    return reels.sort((a, b) => b.createdAtTimestamp - a.createdAtTimestamp);
  }

  async buildReel(fileName) {
    const videoPath = path.join(this.videoDirectory, fileName);
    const stats = await fsp.stat(videoPath);

    return {
      fileName,
      baseName: path.basename(fileName, path.extname(fileName)),
      videoPath,
      videoUrl: toPublicUrl(videoPath),
      createdAt: stats.mtime.toISOString(),
      createdAtTimestamp: stats.mtime.getTime(),
      size: stats.size,
      sizeLabel: this.formatFileSize(stats.size),
    };
  }

  async deleteReel(fileName) {
    const videoPath = this.getSafeVideoPath(fileName);
    const baseName = path.basename(fileName, path.extname(fileName));
    const deletedFiles = [];
    const skippedFiles = [];

    await this.deleteIfExists(videoPath, deletedFiles, skippedFiles);

    for (const subtitlePath of this.getRelatedSubtitlePaths(baseName)) {
      await this.deleteIfExists(subtitlePath, deletedFiles, skippedFiles);
    }

    const uploadPaths = await this.getRelatedUploadPaths(baseName);

    for (const uploadPath of uploadPaths) {
      await this.deleteCachedTranscriptionForAudio(uploadPath, deletedFiles, skippedFiles);
      await this.deleteIfExists(uploadPath, deletedFiles, skippedFiles);
    }

    return {
      deletedFiles,
      skippedFiles,
    };
  }

  getSafeVideoPath(fileName) {
    if (path.basename(fileName) !== fileName || path.extname(fileName).toLowerCase() !== '.mp4') {
      throw new Error('Invalid reel filename.');
    }

    const resolvedVideoDirectory = path.resolve(this.videoDirectory);
    const resolvedVideoPath = path.resolve(this.videoDirectory, fileName);

    if (!isInsideDirectory(resolvedVideoDirectory, resolvedVideoPath)) {
      throw new Error('Invalid reel path.');
    }

    return resolvedVideoPath;
  }

  getRelatedSubtitlePaths(baseName) {
    return ['.ass', '.srt'].map((extension) => path.resolve(
      this.subtitleDirectory,
      `${baseName}${extension}`,
    ));
  }

  async getRelatedUploadPaths(baseName) {
    try {
      const entries = await fsp.readdir(this.uploadDirectory, { withFileTypes: true });
      const resolvedUploadDirectory = path.resolve(this.uploadDirectory);

      return entries
        .filter((entry) => entry.isFile())
        .filter((entry) => path.basename(entry.name, path.extname(entry.name)) === baseName)
        .map((entry) => path.resolve(this.uploadDirectory, entry.name))
        .filter((uploadPath) => isInsideDirectory(resolvedUploadDirectory, uploadPath));
    } catch (error) {
      if (error.code === 'ENOENT') {
        return [];
      }

      throw error;
    }
  }

  async deleteCachedTranscriptionForAudio(audioPath, deletedFiles, skippedFiles) {
    try {
      const cachePath = await transcriptionCacheService.getCachePathForAudio(audioPath);

      await this.deleteIfExists(cachePath, deletedFiles, skippedFiles);
    } catch (error) {
      skippedFiles.push({
        path: audioPath,
        reason: error.message,
      });
    }
  }

  async deleteIfExists(filePath, deletedFiles, skippedFiles) {
    try {
      if (!fs.existsSync(filePath)) {
        return;
      }

      await fsp.unlink(filePath);
      deletedFiles.push(filePath);
    } catch (error) {
      skippedFiles.push({
        path: filePath,
        reason: error.message,
      });
    }
  }

  formatFileSize(bytes) {
    if (bytes < 1024) {
      return `${bytes} B`;
    }

    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
}

export const reelLibraryService = new ReelLibraryService();
