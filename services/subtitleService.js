//=======================================================================
// Imports
//=======================================================================
import fs from 'node:fs/promises';
import path from 'node:path';
import { formatAssTimestamp, formatSrtTimestamp } from '../utils/formatSrtTimestamp.js';

/**
 * Service for turning parsed transcription cues into subtitle files.
 *
 * Owns subtitle text generation and saving subtitle files to disk. It expects
 * already-parsed cues and does not call transcription or video rendering logic.
 */
//=======================================================================
// Subtitle service class
//=======================================================================
export class SubtitleService {
  //=======================================================================
  // Store the folder where generated subtitle files will be saved
  //=======================================================================
  // Let callers override the subtitle output folder, while keeping a project default.
  constructor({ outputDirectory = 'outputs/subtitles' } = {}) {
    this.outputDirectory = outputDirectory;
  }

  //=======================================================================
  // Convert parsed cues into basic SRT subtitle text
  //=======================================================================
  generateSrt(cues) {
    // SRT files are made of numbered blocks separated by a blank line.
    return cues
      .map((cue, index) => {
        const subtitleNumber = index + 1;
        const start = formatSrtTimestamp(cue.start);
        const end = formatSrtTimestamp(cue.end);

        return `${subtitleNumber}
                ${start} --> ${end}
                ${cue.text}`;
      })
      .join('\n\n');
  }

  //=======================================================================
  // Convert parsed cues into styled ASS subtitle text for video rendering
  //=======================================================================
  generateAss(cues) {
    const header = `[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,93,&H00F5F5F5,&H99F5F5F5,&HAA000000,&H66000000,0,0,0,0,100,100,0,0,1,5,1,5,96,96,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text`;

    const events = cues.flatMap((cue) => this.generateAssEventsForCue(cue));

    return `${header}\n${events.join('\n')}\n`;
  }

  //=======================================================================
  // Build ASS dialogue events for one cue with word-by-word reveal timing
  //=======================================================================
  generateAssEventsForCue(cue) {
    const displayWords = this.tokenizeCueText(cue.text);
    const timedWords = Array.isArray(cue.words) ? cue.words.filter((word) => word.text) : [];

    if (displayWords.length === 0) {
      return [this.createAssDialogue(cue.start, cue.end, this.escapeAssText(cue.text))];
    }

    const wordTimings = this.buildDisplayWordTimings(displayWords, timedWords, cue);
    const fullText = this.joinDisplayWords(displayWords);
    const events = [];

    if (cue.start < wordTimings[0].start) {
      events.push(this.createAssDialogue(cue.start, wordTimings[0].start, this.fadeText(fullText)));
    }

    displayWords.forEach((word, index) => {
      const nextWordTiming = wordTimings[index + 1];
      const start = Math.max(cue.start, wordTimings[index].start);
      const end = nextWordTiming ? Math.min(cue.end, nextWordTiming.start) : cue.end;

      if (end <= start) {
        return;
      }

      const spokenText = this.joinDisplayWords(displayWords.slice(0, index + 1));
      const upcomingText = this.joinDisplayWords(displayWords.slice(index + 1));

      const dialogueText = upcomingText
        ? `${this.brightText(spokenText)} ${this.fadeText(upcomingText)}`
        : this.brightText(spokenText);

      events.push(this.createAssDialogue(start, end, dialogueText));
    });

    return events;
  }

  //=======================================================================
  // Split cue text into display words and normalized matching words
  //=======================================================================
  tokenizeCueText(text) {
    return String(text)
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((word) => ({
        text: word,
        normalizedText: this.normalizeWord(word),
      }));
  }

  //=======================================================================
  // Build timings for every displayed word in the subtitle line
  //=======================================================================
  buildDisplayWordTimings(displayWords, timedWords, cue) {
    const matchedTimings = this.matchDisplayWordsToTimedWords(displayWords, timedWords);

    if (matchedTimings.every(Boolean)) {
      return matchedTimings;
    }

    return this.fillMissingWordTimings(matchedTimings, cue);
  }

  //=======================================================================
  // Match words shown on screen to word timestamps from transcription
  //=======================================================================
  matchDisplayWordsToTimedWords(displayWords, timedWords) {
    const matchedTimings = new Array(displayWords.length).fill(null);
    let timedWordIndex = 0;

    displayWords.forEach((displayWord, displayWordIndex) => {
      const matchedTimedWordIndex = this.findMatchingTimedWordIndex(
        displayWord,
        timedWords,
        timedWordIndex,
      );

      if (matchedTimedWordIndex === -1) {
        return;
      }

      const timedWord = timedWords[matchedTimedWordIndex];

      matchedTimings[displayWordIndex] = {
        start: timedWord.start,
        end: timedWord.end,
      };
      timedWordIndex = matchedTimedWordIndex + 1;
    });

    return matchedTimings;
  }

  //=======================================================================
  // Search nearby timestamped words for the current displayed word
  //=======================================================================
  findMatchingTimedWordIndex(displayWord, timedWords, startIndex) {
    const maxLookahead = 4;
    const searchEnd = Math.min(timedWords.length, startIndex + maxLookahead);

    for (let index = startIndex; index < searchEnd; index += 1) {
      const timedWord = timedWords[index];

      if (this.wordsAreSimilar(displayWord.normalizedText, this.normalizeWord(timedWord.text))) {
        return index;
      }
    }

    return -1;
  }

  //=======================================================================
  // Decide whether a displayed word and timestamped word are close enough
  //=======================================================================
  wordsAreSimilar(displayWord, timedWord) {
    if (!displayWord || !timedWord) {
      return false;
    }

    if (displayWord === timedWord) {
      return true;
    }

    if (displayWord.length < 3 || timedWord.length < 3) {
      return false;
    }

    return displayWord.includes(timedWord) || timedWord.includes(displayWord);
  }

  //=======================================================================
  // Fill timing gaps when transcription words are missing or unmatched
  //=======================================================================
  fillMissingWordTimings(matchedTimings, cue) {
    const timings = [...matchedTimings];
    const matchedIndexes = timings
      .map((timing, index) => (timing ? index : -1))
      .filter((index) => index !== -1);

    if (matchedIndexes.length === 0) {
      return this.distributeTimingsAcrossRange(timings.length, cue.start, cue.end);
    }

    this.fillLeadingMissingTimings(timings, cue.start, matchedIndexes[0]);

    for (let i = 0; i < matchedIndexes.length - 1; i += 1) {
      this.fillMiddleMissingTimings(timings, matchedIndexes[i], matchedIndexes[i + 1]);
    }

    this.fillTrailingMissingTimings(timings, matchedIndexes[matchedIndexes.length - 1], cue.end);

    return timings;
  }

  //=======================================================================
  // Fill words before the first matched word timestamp
  //=======================================================================
  fillLeadingMissingTimings(timings, cueStart, firstMatchedIndex) {
    if (firstMatchedIndex === 0) {
      return;
    }

    const generatedTimings = this.distributeTimingsAcrossRange(
      firstMatchedIndex,
      cueStart,
      timings[firstMatchedIndex].start,
    );

    generatedTimings.forEach((timing, index) => {
      timings[index] = timing;
    });
  }

  //=======================================================================
  // Fill words between two matched word timestamps
  //=======================================================================
  fillMiddleMissingTimings(timings, previousMatchedIndex, nextMatchedIndex) {
    const missingCount = nextMatchedIndex - previousMatchedIndex - 1;

    if (missingCount <= 0) {
      return;
    }

    const generatedTimings = this.distributeTimingsAcrossRange(
      missingCount,
      timings[previousMatchedIndex].end,
      timings[nextMatchedIndex].start,
    );

    generatedTimings.forEach((timing, index) => {
      timings[previousMatchedIndex + index + 1] = timing;
    });
  }

  //=======================================================================
  // Fill words after the last matched word timestamp
  //=======================================================================
  fillTrailingMissingTimings(timings, lastMatchedIndex, cueEnd) {
    const missingCount = timings.length - lastMatchedIndex - 1;

    if (missingCount <= 0) {
      return;
    }

    const generatedTimings = this.distributeTimingsAcrossRange(
      missingCount,
      timings[lastMatchedIndex].end,
      cueEnd,
    );

    generatedTimings.forEach((timing, index) => {
      timings[lastMatchedIndex + index + 1] = timing;
    });
  }

  //=======================================================================
  // Spread missing word timings evenly across a known time range
  //=======================================================================
  distributeTimingsAcrossRange(count, start, end) {
    if (count <= 0) {
      return [];
    }

    const safeEnd = end > start ? end : start + count * 0.2;
    const duration = (safeEnd - start) / count;

    return Array.from({ length: count }, (_, index) => ({
      start: start + duration * index,
      end: start + duration * (index + 1),
    }));
  }

  //=======================================================================
  // Join displayed words back into escaped ASS subtitle text
  //=======================================================================
  joinDisplayWords(words) {
    return words.map((word) => this.escapeAssText(word.text)).join(' ');
  }

  //=======================================================================
  // Normalize words so text matching ignores case and punctuation
  //=======================================================================
  normalizeWord(word) {
    return String(word)
      .toLowerCase()
      .replace(/[^\p{L}\p{N}'’]/gu, '');
  }

  //=======================================================================
  // Create one ASS Dialogue line for FFmpeg subtitle burning
  //=======================================================================
  createAssDialogue(start, end, text) {
    return `Dialogue: 0,${formatAssTimestamp(start)},${formatAssTimestamp(end)},Default,,0,0,0,,${text}`;
  }

  //=======================================================================
  // ASS text style helpers for spoken and upcoming words
  //=======================================================================
  brightText(text) {
    return `{\\alpha&H00&}${text}`;
  }

  fadeText(text) {
    return `{\\alpha&H99&}${text}`;
  }

  //=======================================================================
  // Escape text so user words do not break ASS subtitle syntax
  //=======================================================================
  escapeAssText(text) {
    return text
      .replace(/\\/g, '\\\\')
      .replace(/{/g, '(')
      .replace(/}/g, ')')
      .replace(/\r?\n/g, '\\N');
  }

  //=======================================================================
  // Save generated SRT text to outputs/subtitles/
  //=======================================================================
  async saveSrtFile(srtText, audioFile) {
    // Ensure the output folder exists before writing the subtitle file.
    await fs.mkdir(this.outputDirectory, { recursive: true });

    // Reuse the uploaded audio filename so the subtitle file is easy to match.
    const audioBaseName = path.basename(audioFile.filename, path.extname(audioFile.filename));
    const subtitlePath = path.join(this.outputDirectory, `${audioBaseName}.srt`);

    await fs.writeFile(subtitlePath, srtText, 'utf8');

    return subtitlePath;
  }

  //=======================================================================
  // Save generated ASS text to outputs/subtitles/
  //=======================================================================
  async saveAssFile(assText, audioFile) {
    await fs.mkdir(this.outputDirectory, { recursive: true });

    const audioBaseName = path.basename(audioFile.filename, path.extname(audioFile.filename));
    const subtitlePath = path.join(this.outputDirectory, `${audioBaseName}.ass`);

    await fs.writeFile(subtitlePath, assText, 'utf8');

    return subtitlePath;
  }
}

//=======================================================================
// Configured service instance used by audioController
//=======================================================================
export const subtitleService = new SubtitleService();
