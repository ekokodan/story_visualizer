import { GoogleGenAI, Type, Modality } from "@google/genai";
import { Story, StorySegment, VocabularyWord } from "../types";

// Helper to validate environment variable
const getApiKey = (): string => {
  const key = process.env.API_KEY;
  if (!key) {
    console.error("API_KEY is missing from environment variables.");
    throw new Error("API Key is missing");
  }
  return key;
};

// --- WAV Header Utilities ---
const writeString = (view: DataView, offset: number, string: string) => {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i));
  }
};

const createWavHeader = (dataLength: number, sampleRate: number = 24000, numChannels: number = 1): Uint8Array => {
  const buffer = new ArrayBuffer(44);
  const view = new DataView(buffer);
  
  // RIFF identifier
  writeString(view, 0, 'RIFF');
  // file length
  view.setUint32(4, 36 + dataLength, true);
  // RIFF type
  writeString(view, 8, 'WAVE');
  // format chunk identifier
  writeString(view, 12, 'fmt ');
  // format chunk length
  view.setUint32(16, 16, true);
  // sample format (1 is PCM)
  view.setUint16(20, 1, true);
  // channel count
  view.setUint16(22, numChannels, true);
  // sample rate
  view.setUint32(24, sampleRate, true);
  // byte rate (sample rate * block align)
  view.setUint32(28, sampleRate * numChannels * 2, true);
  // block align (channel count * bytes per sample)
  view.setUint16(32, numChannels * 2, true);
  // bits per sample
  view.setUint16(34, 16, true);
  // data chunk identifier
  writeString(view, 36, 'data');
  // data chunk length
  view.setUint32(40, dataLength, true);

  return new Uint8Array(buffer);
};
// ----------------------------

// 1. Generate the Story Text and Structure
export const generateStoryContent = async (topic: string): Promise<Story> => {
  const ai = new GoogleGenAI({ apiKey: getApiKey() });

  const prompt = `
    Write a charming, simple French story for beginners about: "${topic}".
    The story should be exactly 4-5 sentences long.
    For each sentence, identify 1-2 key vocabulary words that are concrete nouns or verbs suitable for visualization.
    
    Return the result in strict JSON format.
  `;

  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          segments: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                text: { type: Type.STRING, description: "The full French sentence." },
                words: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      word: { type: Type.STRING, description: "The specific French word in the sentence." },
                      translation: { type: Type.STRING, description: "English translation." },
                      imagePrompt: { type: Type.STRING, description: "A simple, clear image prompt for this object/action, cartoon style, white background." }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  });

  if (!response.text) {
    throw new Error("No content generated");
  }

  let data: any;
  try {
    const text = response.text.trim();
    if (text.startsWith('```json')) {
       const match = text.match(/```json\n([\s\S]*?)\n```/);
       data = JSON.parse(match ? match[1] : text.replace(/```json|```/g, ''));
    } else {
       data = JSON.parse(text);
    }
  } catch (e) {
    console.error("JSON Parse Error:", e);
    throw new Error("Failed to parse story data");
  }

  if (!data) {
     throw new Error("Empty data received");
  }
  
  const rawSegments = Array.isArray(data.segments) ? data.segments : [];
  
  const processedSegments: StorySegment[] = rawSegments.map((seg: any, index: number) => ({
    id: `seg-${index}`,
    text: seg.text || "",
    words: (Array.isArray(seg.words) ? seg.words : []).map((w: any, wIndex: number) => ({
      ...w,
      id: `word-${index}-${wIndex}`,
      imageUrl: undefined // Placeholder
    }))
  }));

  return {
    title: data.title || "Untitled Story",
    topic,
    segments: processedSegments
  };
};

// 2. Generate Image for a Vocabulary Word
export const generateVocabularyImage = async (imagePrompt: string): Promise<string> => {
  const ai = new GoogleGenAI({ apiKey: getApiKey() });

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: {
        parts: [
          { text: `Simple, cute, storybook illustration, isolated on white background: ${imagePrompt}` }
        ]
      },
      config: {
      }
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
        if (part.inlineData && part.inlineData.data) {
             return `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
        }
    }
    return "https://picsum.photos/200/200";

  } catch (error) {
    console.error("Image generation failed", error);
    return "https://picsum.photos/200/200";
  }
};

// 3. Generate TTS Audio for a Sentence
export const generateSentenceAudio = async (text: string): Promise<string> => {
  const ai = new GoogleGenAI({ apiKey: getApiKey() });

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-preview-tts",
      contents: [{ parts: [{ text: text }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' }, 
            },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) throw new Error("No audio data returned");

    // Decode Base64 to Uint8Array
    const binaryString = atob(base64Audio);
    const audioData = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      audioData[i] = binaryString.charCodeAt(i);
    }

    // Add WAV header
    const wavHeader = createWavHeader(audioData.length);
    const wavBlob = new Blob([wavHeader, audioData], { type: 'audio/wav' });

    // Return Blob URL
    return URL.createObjectURL(wavBlob);

  } catch (error) {
    console.error("Audio generation failed", error);
    throw error;
  }
};