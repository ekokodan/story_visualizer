export interface VocabularyWord {
  id: string;
  word: string; // The French word as it appears in text
  translation: string; // English translation
  imagePrompt: string; // Prompt for generating the image
  imageUrl?: string; // URL of generated image (filled later)
}

export interface StorySegment {
  id: string;
  text: string; // The full sentence text
  words: VocabularyWord[]; // Vocabulary words found in this segment
  audioUrl?: string; // URL of the generated TTS audio
}

export interface Story {
  title: string;
  topic: string;
  segments: StorySegment[];
}

export enum AppState {
  IDLE = 'IDLE',
  GENERATING_STORY = 'GENERATING_STORY',
  GENERATING_ASSETS = 'GENERATING_ASSETS',
  READY = 'READY',
  ERROR = 'ERROR'
}
