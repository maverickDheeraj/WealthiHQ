
import React, { useState, useRef, useEffect } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality, Blob } from '@google/genai';

// Helper for Audio Worklet/ScriptProcessor
const createBlob = (data: Float32Array): Blob => {
  const l = data.length;
  const int16 = new Int16Array(l);
  for (let i = 0; i < l; i++) {
    int16[i] = data[i] * 32768;
  }
  const binary = String.fromCharCode(...new Uint8Array(int16.buffer));
  const base64 = btoa(binary);
  
  return {
    data: base64,
    mimeType: 'audio/pcm;rate=16000',
  };
};

// Helper to decode Base64 to ArrayBuffer for playback
const decodeAudioData = async (
  base64: string,
  ctx: AudioContext
): Promise<AudioBuffer> => {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  
  // Create an AudioBuffer (1 channel, 24kHz as per Gemini output)
  const float32 = new Float32Array(bytes.length / 2);
  const dataInt16 = new Int16Array(bytes.buffer);
  
  for (let i = 0; i < dataInt16.length; i++) {
    float32[i] = dataInt16[i] / 32768.0;
  }

  const buffer = ctx.createBuffer(1, float32.length, 24000);
  buffer.getChannelData(0).set(float32);
  return buffer;
};

interface VoiceAgentProps {
  isOpen: boolean;
  onClose: () => void;
  currency?: string;
  lifeExpectancy?: number;
}

const VoiceAgent: React.FC<VoiceAgentProps> = ({ isOpen, onClose, currency = 'USD', lifeExpectancy = 85 }) => {
  const [isConnected, setIsConnected] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [volume, setVolume] = useState(0); // For visualizer
  const videoRef = useRef<HTMLVideoElement>(null);
  
  // Audio Context Refs
  const inputContextRef = useRef<AudioContext | null>(null);
  const outputContextRef = useRef<AudioContext | null>(null);
  const sessionRef = useRef<any>(null);
  const nextStartTimeRef = useRef<number>(0);
  
  // Cleanup function
  const disconnect = () => {
    if (sessionRef.current) {
      sessionRef.current = null;
    }
    if (inputContextRef.current) {
      inputContextRef.current.close();
      inputContextRef.current = null;
    }
    if (outputContextRef.current) {
      outputContextRef.current.close();
      outputContextRef.current = null;
    }
    setIsConnected(false);
    setIsSpeaking(false);
  };

  useEffect(() => {
    if (!isOpen) {
      disconnect();
      return;
    }

    const startSession = async () => {
      try {
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
        
        // Initialize Audio Contexts
        inputContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
        outputContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });

        // Get User Media
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        
        // Connect Live Session
        const sessionPromise = ai.live.connect({
          model: 'gemini-2.5-flash-native-audio-preview-09-2025',
          callbacks: {
            onopen: () => {
              setIsConnected(true);
              
              // Setup Input Stream
              if (!inputContextRef.current) return;
              const source = inputContextRef.current.createMediaStreamSource(stream);
              const scriptProcessor = inputContextRef.current.createScriptProcessor(4096, 1, 1);
              
              scriptProcessor.onaudioprocess = (e) => {
                const inputData = e.inputBuffer.getChannelData(0);
                
                // Simple volume meter logic
                let sum = 0;
                for(let i = 0; i < inputData.length; i++) sum += inputData[i] * inputData[i];
                const rms = Math.sqrt(sum / inputData.length);
                setVolume(Math.min(rms * 10, 1)); // Scale for visual

                const pcmBlob = createBlob(inputData);
                sessionPromise.then(session => {
                  session.sendRealtimeInput({ media: pcmBlob });
                });
              };
              
              source.connect(scriptProcessor);
              scriptProcessor.connect(inputContextRef.current.destination);
            },
            onmessage: async (msg: LiveServerMessage) => {
              // Handle Audio Output
              const base64Audio = msg.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
              if (base64Audio && outputContextRef.current) {
                setIsSpeaking(true);
                const audioBuffer = await decodeAudioData(base64Audio, outputContextRef.current);
                const source = outputContextRef.current.createBufferSource();
                source.buffer = audioBuffer;
                source.connect(outputContextRef.current.destination);
                
                // Gapless playback logic
                const currentTime = outputContextRef.current.currentTime;
                const startTime = Math.max(currentTime, nextStartTimeRef.current);
                source.start(startTime);
                nextStartTimeRef.current = startTime + audioBuffer.duration;
                
                source.onended = () => {
                   // Simple check: if time has passed next start time, we aren't speaking
                   if (outputContextRef.current && outputContextRef.current.currentTime >= nextStartTimeRef.current) {
                       setIsSpeaking(false);
                   }
                };
              }

              // Handle Interruptions
              if (msg.serverContent?.interrupted) {
                nextStartTimeRef.current = 0;
                setIsSpeaking(false);
              }
            },
            onclose: () => {
              setIsConnected(false);
            },
            onerror: (err) => {
              console.error("Gemini Live Error:", err);
              setIsConnected(false);
            }
          },
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } }
            },
            systemInstruction: `
              You are 'FinPlan', a friendly, expert retirement planning assistant for the global market, currently assisting a user who thinks in ${currency}.
              The user expects their retirement funds to last until age ${lifeExpectancy}.
              
              1. Ask for: Current Age, Desired Retirement Age, Current Savings (Corpus), Monthly Savings, and Estimated Monthly Expenses in Retirement.
              2. Do not ask all questions at once. Be conversational.
              3. Assume 6% Inflation, 10% Equity Return, 5% Debt Return if not specified, but mention these are standard assumptions.
              4. When you have the data, give a rough estimate of the required corpus and if they are on track.
              5. Keep responses concise (short sentences) as this is a voice conversation.
              6. Use standard terms for the selected currency ${currency}.
            `
          }
        });
        
        sessionRef.current = sessionPromise;

      } catch (err) {
        console.error("Failed to start voice agent", err);
        onClose();
      }
    };

    startSession();

    return () => disconnect();
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-80 backdrop-blur-sm transition-opacity">
      <div className="bg-slate-900 rounded-2xl p-8 w-full max-w-md flex flex-col items-center shadow-2xl border border-slate-700">
        
        {/* Header */}
        <div className="w-full flex justify-between items-center mb-8">
            <h3 className="text-white font-semibold text-lg flex items-center">
                <span className="w-2 h-2 bg-red-500 rounded-full mr-2 animate-pulse"></span>
                Live Voice Agent
            </h3>
            <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors">
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
        </div>

        {/* Visualizer */}
        <div className="relative w-48 h-48 mb-8 flex items-center justify-center">
            {/* Outer Glow */}
            <div className={`absolute inset-0 bg-blue-500 rounded-full blur-xl transition-opacity duration-200 ${isConnected ? 'opacity-20' : 'opacity-0'}`} 
                 style={{ transform: `scale(${1 + volume})` }}></div>
            
            {/* Core Circle */}
            <div className={`w-32 h-32 rounded-full flex items-center justify-center transition-all duration-300 ${isSpeaking ? 'bg-blue-600 shadow-[0_0_30px_rgba(37,99,235,0.6)]' : 'bg-slate-800'}`}>
                {isConnected ? (
                     <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`text-white transition-transform ${isSpeaking ? 'scale-110' : 'scale-100'}`}><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><line x1="12" y1="19" x2="12" y2="23"></line><line x1="8" y1="23" x2="16" y2="23"></line></svg>
                ) : (
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-white"></div>
                )}
            </div>
            
            {/* Ripple Effects for Volume */}
            {isConnected && (
                <>
                    <div className="absolute inset-0 border-2 border-blue-500/30 rounded-full transition-transform duration-75"
                         style={{ transform: `scale(${1 + volume * 0.5})` }}></div>
                    <div className="absolute inset-0 border border-blue-400/20 rounded-full transition-transform duration-100"
                         style={{ transform: `scale(${1 + volume * 1.2})` }}></div>
                </>
            )}
        </div>

        {/* Status Text */}
        <div className="text-center space-y-2">
            <p className="text-xl font-medium text-white">
                {isConnected ? (isSpeaking ? "FinPlan is speaking..." : "Listening...") : "Connecting..."}
            </p>
            <p className="text-sm text-slate-400 max-w-xs">
                {isConnected 
                    ? `Start by saying 'Hi, help me plan my retirement in ${currency}.'` 
                    : "Establishing secure connection with Gemini Live..."}
            </p>
        </div>

        {/* Controls */}
        <div className="mt-8">
            <button 
                onClick={onClose}
                className="px-6 py-2 bg-red-600/20 text-red-400 border border-red-600/50 rounded-full hover:bg-red-600/30 transition-colors text-sm font-medium"
            >
                End Call
            </button>
        </div>

      </div>
    </div>
  );
};

export default VoiceAgent;
