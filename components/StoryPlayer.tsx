import React, { useState, useEffect, useRef } from 'react';
import { Story, StorySegment, VocabularyWord } from '../types';
import { VocabularyInline } from './VocabularyInline';
import { Play, Pause, RotateCcw, Volume2, BrainCircuit, CheckCircle, Sparkles, ArrowRight } from 'lucide-react';

interface StoryPlayerProps {
  story: Story;
  onReset: () => void;
}

type PlayerMode = 'READING' | 'QUIZ' | 'SUMMARY';

export const StoryPlayer: React.FC<StoryPlayerProps> = ({ story, onReset }) => {
  // --- State: General ---
  const [mode, setMode] = useState<PlayerMode>('READING');
  
  // --- State: Reading Mode ---
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentSegmentIndex, setCurrentSegmentIndex] = useState<number>(-1);
  const [currentWordIndex, setCurrentWordIndex] = useState<number>(-1);
  const [isStoryComplete, setIsStoryComplete] = useState(false);

  // --- State: Quiz Mode ---
  const [quizSelectedWordId, setQuizSelectedWordId] = useState<string | null>(null);
  const [quizSolvedWords, setQuizSolvedWords] = useState<Set<string>>(new Set());
  const [quizErrorId, setQuizErrorId] = useState<string | null>(null);

  // --- Refs ---
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  // ---------------------------------------------------------------------------
  // LIFECYCLE & AUDIO
  // ---------------------------------------------------------------------------

  useEffect(() => {
    audioRef.current = new Audio();
    audioRef.current.preload = 'auto'; 
    return () => stopAll();
  }, []);

  const stopAll = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current.onended = null;
    }
    if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
  };

  useEffect(() => {
    if (!audioRef.current) return;
    const onAudioEnded = () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      setCurrentWordIndex(-1);
      advanceToNextSegment(currentSegmentIndex);
    };
    audioRef.current.onended = onAudioEnded;
    return () => { if (audioRef.current) audioRef.current.onended = null; };
  }, [currentSegmentIndex, story.segments.length]);

  // Karaoke Logic
  useEffect(() => {
    if (!isPlaying || currentSegmentIndex === -1 || mode !== 'READING') return;

    const trackProgress = () => {
      if (!audioRef.current) return;
      
      const { currentTime, duration } = audioRef.current;
      if (!duration || !story.segments[currentSegmentIndex]) return;

      const segment = story.segments[currentSegmentIndex];
      const text = segment.text;
      const progress = currentTime / duration;
      const targetCharIndex = Math.floor(progress * text.length);
      
      let charCount = 0;
      const words = text.split(/\s+/);
      let foundIndex = -1;
      
      for (let i = 0; i < words.length; i++) {
        const wordLen = words[i].length;
        if (targetCharIndex >= charCount && targetCharIndex < charCount + wordLen + 1) {
          foundIndex = i;
          break;
        }
        charCount += wordLen + 1; 
      }

      if (foundIndex !== -1 && foundIndex !== currentWordIndex) {
        setCurrentWordIndex(foundIndex);
      }
      rafRef.current = requestAnimationFrame(trackProgress);
    };

    rafRef.current = requestAnimationFrame(trackProgress);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [isPlaying, currentSegmentIndex, story.segments, mode]);

  // ---------------------------------------------------------------------------
  // READING LOGIC
  // ---------------------------------------------------------------------------

  const advanceToNextSegment = (prevIndex: number) => {
    const nextIndex = prevIndex + 1;
    if (nextIndex < story.segments.length) {
      setCurrentSegmentIndex(nextIndex);
      playSegment(nextIndex);
    } else {
      setIsPlaying(false);
      setCurrentSegmentIndex(-1);
      setCurrentWordIndex(-1);
      setIsStoryComplete(true);
    }
  };

  const playSegment = (index: number) => {
    const segment = story.segments[index];
    if (timeoutRef.current) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }

    if (segment && segment.audioUrl && audioRef.current) {
      audioRef.current.src = segment.audioUrl;
      setCurrentWordIndex(0); 
      const playPromise = audioRef.current.play();
      if (playPromise !== undefined) {
        playPromise.catch(e => {
          console.error("Playback error:", e);
          handlePlaybackError(segment.text);
        });
      }
    } else {
      handlePlaybackError(segment ? segment.text : "");
    }
  };

  const handlePlaybackError = (text: string) => {
    const duration = Math.max(2000, text.length * 80);
    if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    timeoutRef.current = window.setTimeout(() => {
       setCurrentSegmentIndex(prev => {
         const next = prev + 1;
         if (next < story.segments.length) {
            playSegment(next);
            return next;
         }
         setIsPlaying(false);
         setIsStoryComplete(true);
         return -1;
       });
    }, duration);
  };

  const togglePlay = () => {
    if (isPlaying) {
      audioRef.current?.pause();
      setIsPlaying(false);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    } else {
      setIsPlaying(true);
      if (currentSegmentIndex === -1 || currentSegmentIndex >= story.segments.length) {
        setIsStoryComplete(false);
        setCurrentSegmentIndex(0);
        playSegment(0);
      } else {
        audioRef.current?.play();
      }
    }
  };

  const restartReading = () => {
    stopAll();
    setIsStoryComplete(false);
    setCurrentSegmentIndex(0);
    setCurrentWordIndex(-1);
    setIsPlaying(true);
    playSegment(0);
  };

  // ---------------------------------------------------------------------------
  // QUIZ LOGIC
  // ---------------------------------------------------------------------------

  const startQuiz = () => {
    stopAll();
    setIsPlaying(false);
    setMode('QUIZ');
    setQuizSolvedWords(new Set());
    setQuizSelectedWordId(null);
  };

  const handleQuizWordClick = (wordId: string) => {
    if (quizSolvedWords.has(wordId)) return;
    setQuizSelectedWordId(wordId);
    setQuizErrorId(null);
  };

  const handleQuizBlankClick = (targetWordId: string) => {
    if (!quizSelectedWordId) return;

    if (quizSelectedWordId === targetWordId) {
      // Correct!
      const newSolved = new Set(quizSolvedWords);
      newSolved.add(targetWordId);
      setQuizSolvedWords(newSolved);
      setQuizSelectedWordId(null);
      setQuizErrorId(null);

      // Check win condition
      const allWordsCount = story.segments.reduce((acc, seg) => acc + seg.words.length, 0);
      if (newSolved.size === allWordsCount) {
        setTimeout(() => setMode('SUMMARY'), 1000);
      }
    } else {
      // Wrong!
      setQuizErrorId(targetWordId);
      setTimeout(() => setQuizErrorId(null), 500);
    }
  };

  // ---------------------------------------------------------------------------
  // RENDERERS
  // ---------------------------------------------------------------------------

  const renderReadingSegment = (segment: StorySegment, segmentIndex: number) => {
    const isSegmentActive = segmentIndex === currentSegmentIndex;
    const words = segment.text.split(/\s+/);

    return (
      <span className="leading-relaxed">
        {words.map((textWord, i) => {
          const cleanWord = textWord.replace(/[.,/#!$%^&*;:{}=\-_`~()]/g, "");
          const vocabMatch = segment.words.find(v => v.word.toLowerCase() === cleanWord.toLowerCase());
          const isWordActive = isSegmentActive && i === currentWordIndex;

          if (vocabMatch) {
            return (
              <VocabularyInline key={`${segment.id}-w-${i}`} word={vocabMatch} isSpeaking={isWordActive} />
            );
          }
          return (
            <span key={`${segment.id}-w-${i}`} className={`inline-block mx-0.5 px-1 py-0.5 rounded transition-colors duration-200 ${isWordActive ? 'bg-indigo-600 text-white shadow-md transform scale-105' : 'text-slate-800'}`}>
              {textWord}
            </span>
          );
        })}
      </span>
    );
  };

  const renderQuizSegment = (segment: StorySegment) => {
    const words = segment.text.split(/\s+/);
    return (
      <span className="leading-relaxed text-lg">
        {words.map((textWord, i) => {
          const cleanWord = textWord.replace(/[.,/#!$%^&*;:{}=\-_`~()]/g, "");
          const vocabMatch = segment.words.find(v => v.word.toLowerCase() === cleanWord.toLowerCase());
          
          if (vocabMatch) {
            const isSolved = quizSolvedWords.has(vocabMatch.id);
            const isError = quizErrorId === vocabMatch.id;
            
            if (isSolved) {
              return (
                <span key={i} className="inline-flex items-center mx-1 px-2 py-1 bg-green-100 text-green-800 rounded-lg border border-green-300 font-bold animate-in zoom-in duration-300">
                  {vocabMatch.word}
                  <CheckCircle size={14} className="ml-1" />
                </span>
              );
            }

            return (
              <span 
                key={i}
                onClick={() => handleQuizBlankClick(vocabMatch.id)}
                className={`
                  inline-block mx-1 w-24 h-8 align-middle border-b-2 border-dashed rounded cursor-pointer transition-all duration-200
                  ${isError ? 'bg-red-100 border-red-500 animate-shake' : 'bg-slate-100 border-indigo-300 hover:bg-indigo-50 hover:border-indigo-500'}
                  ${quizSelectedWordId ? 'ring-2 ring-indigo-200 ring-offset-1' : ''}
                `}
              />
            );
          }
          return <span key={i} className="mx-0.5 text-slate-500">{textWord}</span>;
        })}
      </span>
    );
  };

  // ---------------------------------------------------------------------------
  // MAIN VIEW
  // ---------------------------------------------------------------------------

  if (mode === 'SUMMARY') {
    return (
      <div className="w-full max-w-4xl mx-auto px-4 py-10 animate-in fade-in slide-in-from-bottom-8 duration-500">
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center p-3 bg-yellow-100 text-yellow-600 rounded-full mb-4">
             <Sparkles size={32} />
          </div>
          <h2 className="text-4xl font-story font-bold text-slate-800 mb-2">Félicitations!</h2>
          <p className="text-slate-600">You've mastered this story.</p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-6 mb-12">
           {story.segments.flatMap(s => s.words).map(word => (
             <div key={word.id} className="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden flex flex-col items-center p-4 hover:shadow-md transition-shadow">
                <div className="w-24 h-24 mb-3 rounded-lg overflow-hidden bg-slate-50">
                  {word.imageUrl && <img src={word.imageUrl} alt={word.translation} className="w-full h-full object-cover" />}
                </div>
                <p className="font-bold text-lg text-slate-800 capitalize">{word.word}</p>
                <p className="text-sm text-slate-500">{word.translation}</p>
             </div>
           ))}
        </div>

        <div className="flex justify-center space-x-4">
           <button onClick={() => setMode('READING')} className="px-6 py-3 rounded-full border border-slate-300 text-slate-600 font-semibold hover:bg-slate-50">
             Read Again
           </button>
           <button onClick={onReset} className="px-6 py-3 rounded-full bg-indigo-600 text-white font-semibold hover:bg-indigo-700 shadow-lg shadow-indigo-200">
             New Story
           </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-4xl mx-auto px-4 pb-48">
      
      {/* Header */}
      <div className="text-center py-10">
        <h1 className="text-5xl font-story font-bold text-slate-800 mb-3 tracking-tight">{story.title}</h1>
        <div className="flex items-center justify-center space-x-2 text-indigo-500">
            <span className="h-px w-8 bg-indigo-300"></span>
            <p className="uppercase tracking-widest text-xs font-bold">
              {mode === 'QUIZ' ? 'Memory Challenge' : 'Lumière Story'}
            </p>
            <span className="h-px w-8 bg-indigo-300"></span>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="space-y-10">
        {story.segments.map((segment, index) => {
          if (mode === 'READING') {
            const isActive = index === currentSegmentIndex;
            return (
              <div 
                key={segment.id}
                className={`
                  transition-all duration-700 ease-in-out px-8 py-6 rounded-3xl border-2
                  ${isActive 
                    ? 'bg-white border-indigo-100 shadow-2xl scale-100 opacity-100' 
                    : 'bg-white/40 border-transparent shadow-none scale-95 opacity-50 blur-[1px]'}
                `}
              >
                <div className="font-story text-3xl leading-[1.8] text-slate-800">
                  {renderReadingSegment(segment, index)}
                </div>
              </div>
            );
          } else {
            // Quiz Mode Segment
            return (
              <div key={segment.id} className="bg-white px-8 py-6 rounded-3xl border border-slate-200 shadow-sm">
                <div className="font-story text-2xl leading-[2] text-slate-400">
                  {renderQuizSegment(segment)}
                </div>
              </div>
            );
          }
        })}
      </div>

      {/* QUIZ MODE: Sticky Word Bank */}
      {mode === 'QUIZ' && (
        <div className="fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-md border-t border-slate-200 p-6 shadow-2xl z-50 animate-in slide-in-from-bottom-full duration-500">
          <div className="max-w-4xl mx-auto">
            <p className="text-center text-sm font-semibold text-slate-500 mb-4 uppercase tracking-wide">
              Tap a word, then tap the blank
            </p>
            <div className="flex flex-wrap justify-center gap-4">
              {story.segments.flatMap(s => s.words).filter(w => !quizSolvedWords.has(w.id)).map(word => (
                <button
                  key={word.id}
                  onClick={() => handleQuizWordClick(word.id)}
                  className={`
                    flex items-center space-x-2 px-4 py-2 rounded-xl border-2 transition-all transform hover:scale-105 active:scale-95
                    ${quizSelectedWordId === word.id 
                      ? 'border-indigo-500 bg-indigo-50 shadow-md scale-105' 
                      : 'border-slate-200 bg-white hover:border-indigo-300'}
                  `}
                >
                  {word.imageUrl && (
                    <img src={word.imageUrl} alt="" className="w-8 h-8 rounded-full object-cover border border-slate-100" />
                  )}
                  <span className="font-bold text-slate-700">{word.word}</span>
                </button>
              ))}
              {/* Reset button specific for quiz if needed, or just let them struggle :) */}
            </div>
          </div>
        </div>
      )}

      {/* READING MODE: Floating Controls */}
      {mode === 'READING' && (
        <div className="fixed bottom-8 left-1/2 transform -translate-x-1/2 z-50 animate-in slide-in-from-bottom-10 fade-in duration-700">
          <div className="bg-slate-900/95 backdrop-blur-xl text-white pl-6 pr-2 py-2.5 rounded-full shadow-2xl flex items-center space-x-4 border border-slate-700/50 ring-1 ring-white/10">
            
            <button 
              onClick={restartReading}
              className="p-3 hover:bg-white/10 rounded-full transition-colors group"
              aria-label="Restart"
            >
              <RotateCcw size={20} className="text-slate-400 group-hover:text-white transition-colors" />
            </button>

            <div className="h-8 w-px bg-slate-700/50" />

            {/* Play/Pause Center */}
            {!isStoryComplete ? (
              <button 
                onClick={togglePlay}
                className="w-16 h-16 bg-indigo-600 hover:bg-indigo-500 rounded-full flex items-center justify-center transition-all hover:scale-105 active:scale-95 shadow-lg shadow-indigo-500/40 ring-4 ring-indigo-500/20"
              >
                {isPlaying ? <Pause size={32} fill="currentColor" /> : <Play size={32} fill="currentColor" className="ml-1" />}
              </button>
            ) : (
              <button 
                onClick={startQuiz}
                className="px-6 h-16 bg-green-500 hover:bg-green-400 rounded-full flex items-center justify-center transition-all hover:scale-105 shadow-lg shadow-green-500/40 font-bold text-lg space-x-2"
              >
                <BrainCircuit size={24} />
                <span>Quiz</span>
              </button>
            )}

            <div className="h-8 w-px bg-slate-700/50" />

            <button 
               onClick={onReset}
               className="px-6 py-3 rounded-full hover:bg-white/10 text-sm font-semibold tracking-wide transition-colors"
            >
              NEW STORY
            </button>

          </div>
        </div>
      )}

    </div>
  );
};