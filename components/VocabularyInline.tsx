import React, { useState } from 'react';
import { VocabularyWord } from '../types';

interface VocabularyInlineProps {
  word: VocabularyWord;
  isSpeaking: boolean; // Is this specific word currently being spoken?
}

export const VocabularyInline: React.FC<VocabularyInlineProps> = ({ word, isSpeaking }) => {
  const [showDetails, setShowDetails] = useState(false);

  return (
    <span className="relative inline-block mx-0.5 group align-baseline">
      {/* The visible word structure */}
      <span 
        className={`
          cursor-pointer px-1 py-0.5 rounded transition-colors duration-200
          border-b-2 border-dashed
          ${isSpeaking 
            ? 'bg-indigo-600 text-white border-transparent shadow-md transform scale-105' 
            : 'text-indigo-900 border-indigo-300 hover:bg-indigo-50 hover:border-indigo-500'}
        `}
        onClick={() => setShowDetails(!showDetails)}
        onMouseEnter={() => setShowDetails(true)}
        onMouseLeave={() => setShowDetails(false)}
      >
        <span className="font-semibold">{word.word}</span>
        
        {/* Inline visual cue (small icon) if image is ready - hidden while speaking to keep text clean */}
        {word.imageUrl && !isSpeaking && (
          <span className="inline-block ml-1 w-4 h-4 align-middle opacity-80">
            <img 
              src={word.imageUrl} 
              alt={word.translation} 
              className="w-full h-full object-cover rounded-full border border-indigo-200"
            />
          </span>
        )}
      </span>

      {/* Popover / Tooltip */}
      <div 
        className={`
          absolute bottom-full left-1/2 -translate-x-1/2 mb-3 
          w-40 bg-white p-3 rounded-xl shadow-xl border border-indigo-100
          z-20 transform transition-all duration-300 origin-bottom
          ${showDetails ? 'opacity-100 scale-100 visible' : 'opacity-0 scale-95 invisible'}
        `}
      >
        <div className="flex flex-col items-center space-y-2">
          {word.imageUrl ? (
            <div className="w-24 h-24 rounded-lg overflow-hidden shadow-sm bg-gray-50">
              <img src={word.imageUrl} alt={word.translation} className="w-full h-full object-contain" />
            </div>
          ) : (
             <div className="w-24 h-24 bg-gray-100 rounded-lg animate-pulse" />
          )}
          <div className="text-center">
            <p className="text-sm font-bold text-gray-800 capitalize">{word.translation}</p>
            <p className="text-xs text-indigo-500 font-medium">{word.word}</p>
          </div>
        </div>
        
        {/* Arrow */}
        <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1.5 border-8 border-transparent border-t-white" />
      </div>
    </span>
  );
};