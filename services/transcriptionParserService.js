export class TranscriptionParserService {
  parseSegments(transcriptionResponse) {
    if (!Array.isArray(transcriptionResponse?.segments)) {
      return [];
    }

    const words = Array.isArray(transcriptionResponse.words) ? transcriptionResponse.words : [];

    return transcriptionResponse.segments.map((segment) => {
      const segmentWords = words
        .filter((word) => word.start < segment.end && word.end > segment.start)
        .map((word) => ({
          start: word.start,
          end: word.end,
          text: word.word.trim(),
        }));
      const lastWord = segmentWords[segmentWords.length - 1];

      return {
        start: segment.start,
        end: lastWord ? Math.max(segment.end, lastWord.end) : segment.end,
        text: segment.text.trim(),
        words: segmentWords,
      };
    });
  }
}

export const transcriptionParserService = new TranscriptionParserService();
