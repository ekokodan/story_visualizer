import React, { useState } from 'react';
import { Story, AppState } from './types';
import * as geminiService from './services/geminiService';
import { StoryPlayer } from './components/StoryPlayer';
import { BookOpen, Sparkles, Image as ImageIcon, Volume2, ArrowRight } from 'lucide-react';

const SUGGESTED_TOPICS = [
  "A morning at a Parisian cafe",
  "A little cat exploring a garden",
  "Cooking a delicious ratatouille",
  "A walk through the lavender fields",
  "The busy metro station"
];

export default function App() {
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  const [story, setStory] = useState<Story | null>(null);
  const [loadingProgress, setLoadingProgress] = useState<string>("");
  const [customTopic, setCustomTopic] = useState("");

  const handleGenerate = async (topic: string) => {
    try {
      setAppState(AppState.GENERATING_STORY);
      setLoadingProgress("Writing your story...");

      // 1. Generate Text Structure
      const generatedStory = await geminiService.generateStoryContent(topic);
      setStory(generatedStory);

      // 2. Generate Assets (Audio & Images)
      // We can start showing the UI structure but keep it in a loading state or show progress
      setAppState(AppState.GENERATING_ASSETS);
      
      const totalSteps = generatedStory.segments.length * 2; // Audio + Images (roughly)
      let completedSteps = 0;
      
      const updateProgress = () => {
        completedSteps++;
        const percent = Math.round((completedSteps / totalSteps) * 100);
        setLoadingProgress(`Creating visuals and narration... ${percent}%`);
      };

      // Process segments in parallel-ish to speed up but not hit rate limits instantly
      // We map over segments and enrich them
      const enrichedSegments = await Promise.all(
        generatedStory.segments.map(async (segment) => {
          
          // Generate Audio
          const audioPromise = geminiService.generateSentenceAudio(segment.text)
            .then(url => {
              updateProgress();
              return url;
            })
            .catch(() => undefined);

          // Generate Images for vocab words
          const wordsPromise = Promise.all(
            segment.words.map(async (word) => {
              const url = await geminiService.generateVocabularyImage(word.imagePrompt);
              // We don't strictly count every image as a "step" for the progress bar to keep it simple, 
              // but we could. Let's just bundle the visual step per segment.
              return { ...word, imageUrl: url };
            })
          ).then(words => {
            updateProgress();
            return words;
          });

          const [audioUrl, enrichedWords] = await Promise.all([audioPromise, wordsPromise]);

          return {
            ...segment,
            audioUrl,
            words: enrichedWords
          };
        })
      );

      setStory({
        ...generatedStory,
        segments: enrichedSegments
      });

      setAppState(AppState.READY);

    } catch (error) {
      console.error(error);
      setAppState(AppState.ERROR);
    }
  };

  const renderIntro = () => (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-purple-50 flex flex-col items-center justify-center p-6 text-slate-800">
      <div className="max-w-2xl w-full text-center space-y-8">
        
        <div className="inline-flex items-center justify-center p-4 bg-white rounded-2xl shadow-xl mb-4">
          <BookOpen className="w-12 h-12 text-indigo-600" />
        </div>
        
        <h1 className="text-5xl font-extrabold tracking-tight text-slate-900 font-story">
          Lumière
        </h1>
        <p className="text-xl text-slate-600 font-light max-w-lg mx-auto leading-relaxed">
          Learn French through immersive visual storytelling. 
          Enter a topic, and we'll weave a story with interactive vocabulary.
        </p>

        <div className="w-full max-w-md mx-auto space-y-4 pt-8">
          <div className="relative group">
            <input
              type="text"
              value={customTopic}
              onChange={(e) => setCustomTopic(e.target.value)}
              placeholder="What should the story be about?"
              className="w-full px-6 py-4 text-lg bg-white border-2 border-slate-200 rounded-full focus:outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 transition-all shadow-sm group-hover:shadow-md"
              onKeyDown={(e) => e.key === 'Enter' && customTopic && handleGenerate(customTopic)}
            />
            <button 
              onClick={() => customTopic && handleGenerate(customTopic)}
              disabled={!customTopic}
              className="absolute right-2 top-2 bottom-2 bg-indigo-600 text-white rounded-full px-6 flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed hover:bg-indigo-700 transition-colors"
            >
              <ArrowRight size={20} />
            </button>
          </div>

          <div className="flex flex-wrap justify-center gap-2 pt-4">
            {SUGGESTED_TOPICS.map((topic) => (
              <button
                key={topic}
                onClick={() => handleGenerate(topic)}
                className="px-4 py-2 bg-white border border-slate-200 rounded-full text-sm text-slate-600 hover:border-indigo-400 hover:text-indigo-600 hover:bg-indigo-50 transition-all"
              >
                {topic}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );

  const renderLoading = () => (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
      <div className="max-w-md w-full bg-white rounded-3xl p-8 shadow-2xl text-center space-y-6">
        <div className="relative w-20 h-20 mx-auto">
          <div className="absolute inset-0 border-4 border-indigo-100 rounded-full"></div>
          <div className="absolute inset-0 border-4 border-indigo-600 rounded-full border-t-transparent animate-spin"></div>
          <Sparkles className="absolute inset-0 m-auto text-indigo-600 w-8 h-8 animate-pulse" />
        </div>
        
        <div>
          <h2 className="text-2xl font-bold text-slate-800 mb-2">Crafting your story</h2>
          <p className="text-slate-500">{loadingProgress}</p>
        </div>

        <div className="flex justify-center space-x-8 text-slate-400 text-sm">
          <div className="flex flex-col items-center space-y-2">
            <div className={`p-2 rounded-full ${appState === AppState.GENERATING_STORY ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-100'}`}>
              <BookOpen size={20} />
            </div>
            <span>Writing</span>
          </div>
          <div className="flex flex-col items-center space-y-2">
            <div className={`p-2 rounded-full ${appState === AppState.GENERATING_ASSETS ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-100'}`}>
              <ImageIcon size={20} />
            </div>
            <span>Drawing</span>
          </div>
          <div className="flex flex-col items-center space-y-2">
            <div className={`p-2 rounded-full ${appState === AppState.GENERATING_ASSETS ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-100'}`}>
              <Volume2 size={20} />
            </div>
            <span>Narrating</span>
          </div>
        </div>
      </div>
    </div>
  );

  const renderError = () => (
    <div className="min-h-screen flex items-center justify-center bg-red-50 p-6">
      <div className="text-center space-y-4">
        <h2 className="text-2xl font-bold text-red-600">Oh non! Something went wrong.</h2>
        <p className="text-red-800">We couldn't generate your story this time.</p>
        <button 
          onClick={() => setAppState(AppState.IDLE)}
          className="px-6 py-3 bg-red-600 text-white rounded-full hover:bg-red-700 transition-colors"
        >
          Try Again
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FDFBF7]"> {/* Creamy paper background */}
      {appState === AppState.IDLE && renderIntro()}
      {(appState === AppState.GENERATING_STORY || appState === AppState.GENERATING_ASSETS) && renderLoading()}
      {appState === AppState.READY && story && (
        <StoryPlayer 
          story={story} 
          onReset={() => {
            setStory(null);
            setAppState(AppState.IDLE);
            setCustomTopic("");
          }} 
        />
      )}
      {appState === AppState.ERROR && renderError()}
    </div>
  );
}
