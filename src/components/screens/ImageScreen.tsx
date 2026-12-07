import React, { useState } from 'react';
import { GeneratedImageItem } from '../../types';
import calmInteriorImg from '../../assets/images/calm_minimalist_interior_1793175429349.jpg';
import zenStoneImg from '../../assets/images/zen_ceramic_stone_1793175444423.jpg';
import calmPavilionImg from '../../assets/images/calm_minimal_pavilion_1793175461614.jpg';

interface ImageScreenProps {
  onTriggerToast: (msg: string) => void;
  onOpenChatWithPrompt: (prompt: string) => void;
}

const PRESET_STYLES = [
  { id: 'Minimalist Architecture', label: 'Architecture', icon: 'architecture', desc: 'Clean lines, travertine & tranquil voids' },
  { id: 'Warm Wabi-Sabi', label: 'Wabi-Sabi', icon: 'cottage', desc: 'Linen, white oak & diffused sunlight' },
  { id: 'Zen Botanical', label: 'Zen & Botanicals', icon: 'local_florist', desc: 'Quiet olive branches, moss & raked sand' },
  { id: 'Stone & Ceramics', label: 'Earthenware', icon: 'diamond', desc: 'Matte clay, river stones & soft shadows' },
  { id: 'Still Life & Linen', label: 'Still Life', icon: 'filter_vintage', desc: 'Curated vessels, rippling linen & calm light' },
  { id: 'Atmospheric Horizon', label: 'Horizon', icon: 'landscape', desc: 'Soft morning haze, tranquil water & dusk' },
];

const ASPECT_RATIOS: Array<{ id: '16:9' | '1:1' | '4:3' | '9:16'; label: string; icon: string }> = [
  { id: '16:9', label: '16:9 Cinema', icon: 'crop_16_9' },
  { id: '1:1', label: '1:1 Square', icon: 'crop_square' },
  { id: '4:3', label: '4:3 Classic', icon: 'crop_landscape' },
  { id: '9:16', label: '9:16 Portrait', icon: 'crop_portrait' },
];


const INITIAL_SHOWCASE: GeneratedImageItem[] = [
  {
    id: 'gen-interior',
    prompt: 'Serene Travertine & Linen Living Space',
    enhancedPrompt:
      'A serene, calm, minimalist living space with smooth natural travertine limestone walls, a low-profile linen sofa, warm sculptural ceramic vase on an oak table, and soft morning sunlight casting gentle shadows through sheer linen curtains, tranquil wabi-sabi architectural photography.',
    url: calmInteriorImg,
    aspectRatio: '16:9',
    style: 'Warm Wabi-Sabi',
    createdAt: 'Curated Studio Render',
    seed: 842109,
  },
  {
    id: 'gen-stone',
    prompt: 'Zen Stoneware & River Pebbles',
    enhancedPrompt:
      'A minimalist still life composition featuring a matte organic stoneware vase with a delicate olive branch, placed next to smooth polished river stones on a raw linen surface, warm soft ambient shadows, neutral beige backdrop, fine art photography.',
    url: zenStoneImg,
    aspectRatio: '1:1',
    style: 'Stone & Ceramics',
    createdAt: 'Curated Studio Render',
    seed: 521904,
  },
  {
    id: 'gen-pavilion',
    prompt: 'Minimalist Water Pavilion at Dawn',
    enhancedPrompt:
      'A peaceful minimalist pavilion with clean horizontal concrete lines next to a completely still reflecting pool, soft misty morning fog, subtle mountain silhouette in the background, tranquil quiet atmosphere, fine art architectural photography.',
    url: calmPavilionImg,
    aspectRatio: '4:3',
    style: 'Minimalist Architecture',
    createdAt: 'Curated Studio Render',
    seed: 391820,
  },
];

export const ImageScreen: React.FC<ImageScreenProps> = ({
  onTriggerToast,
  onOpenChatWithPrompt,
}) => {
  const [promptInput, setPromptInput] = useState('');
  const [selectedStyle, setSelectedStyle] = useState('Warm Wabi-Sabi');
  const [selectedAspect, setSelectedAspect] = useState<'16:9' | '1:1' | '4:3' | '9:16'>('16:9');
  const [enhancePrompt, setEnhancePrompt] = useState(true);

  const [isGenerating, setIsGenerating] = useState(false);
  const [gallery, setGallery] = useState<GeneratedImageItem[]>(INITIAL_SHOWCASE);
  const [activeImage, setActiveImage] = useState<GeneratedImageItem>(INITIAL_SHOWCASE[0]);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [askInput, setAskInput] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const [isVoiceActive, setIsVoiceActive] = useState(false);
  const [briefingText, setBriefingText] = useState('');

  const handleAskQuery = async (queryText?: string) => {
    const q = (queryText || askInput).trim();
    if (!q) return;

    setIsAsking(true);
    onTriggerToast('Consulting Aven visual stylist...');

    try {
      const res = await fetch('/api/gemini/synth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: q,
          domain: 'image',
          model: 'gemini-3.1-flash-lite',
        }),
      });
      const data = await res.json();
      if (data.text) {
        setBriefingText(data.text);
      }
    } catch {
      setBriefingText(
        `“For '${q}': Use soft, diffused morning window light, tactile linen and stoneware, and ample breathing room in your composition.”`
      );
    } finally {
      setIsAsking(false);
    }
  };

  const toggleVoice = () => {
    const nextState = !isVoiceActive;
    setIsVoiceActive(nextState);
    if (nextState) {
      onTriggerToast('Voice channel open. Listening for styling directive...');
      setTimeout(() => {
        setIsVoiceActive(false);
      }, 2000);
    }
  };

  const handleGenerateImage = async (overridePrompt?: string) => {
    const textToRun = (overridePrompt || promptInput).trim();
    if (!textToRun || isGenerating) return;

    setIsGenerating(true);
    onTriggerToast('Synthesizing calm visual canvas...');

    try {
      const res = await fetch('/api/image/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: textToRun,
          style: selectedStyle,
          aspectRatio: selectedAspect,
          enhance: enhancePrompt,
        }),
      });

      const data = await res.json();
      if (data.success && data.imageUrl) {
        const newItem: GeneratedImageItem = {
          id: `img-${Date.now()}`,
          prompt: textToRun,
          enhancedPrompt: data.enhancedPrompt || textToRun,
          url: data.imageUrl,
          aspectRatio: selectedAspect,
          style: selectedStyle,
          createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          seed: data.seed,
        };

        setGallery((prev) => [newItem, ...prev]);
        setActiveImage(newItem);
        setBriefingText(
          `“Visual complete for '${textToRun}': Rendered with ${selectedStyle} balance, natural illumination, and calm tonal depth.”`
        );
        onTriggerToast('Visual synthesis complete. Loaded to gallery.');
      } else {
        throw new Error('Image generation endpoint failed');
      }
    } catch {
      setBriefingText(
        `Unable to reach the image studio right now for '${textToRun}'. Please try again in a moment.`
      );
      onTriggerToast('Could not generate image right now.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadImage = (url: string, filename: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filename.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.jpg`;
    a.target = '_blank';
    a.rel = 'noreferrer';
    a.click();
    onTriggerToast('Visual download initialized.');
  };

  const handleCopyPrompt = (text: string) => {
    navigator.clipboard.writeText(text);
    onTriggerToast('Prompt copied to clipboard.');
  };

  return (
    <div className="flex flex-col w-full max-w-4xl mx-auto px-3 sm:px-6 space-y-5 pt-4 pb-12">
      {/* Studio Overview Card */}
      <div className="flex flex-col bg-surface rounded-2xl p-5 sm:p-6 border border-outline-variant space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <span className="font-body-sm text-xs text-primary font-medium">Image Studio</span>
            <h1 className="font-headline-lg-mobile text-2xl sm:text-3xl text-black font-normal mt-0.5">
              Calm Visual Canvas
            </h1>
          </div>
          <span className="inline-flex items-center gap-1.5 bg-surface-container-low px-3 py-1 rounded-full border border-outline-variant text-xs text-black/75">
            <span className="w-1.5 h-1.5 rounded-full bg-primary"></span>
            Studio Ready
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="flex flex-col p-3 bg-surface-container-low rounded-xl border border-outline-variant">
            <span className="font-body-sm text-[11px] text-black/60">Active Style</span>
            <span className="font-body-md text-xs sm:text-sm text-black font-semibold mt-0.5 truncate">
              {selectedStyle}
            </span>
          </div>
          <div className="flex flex-col p-3 bg-surface-container-low rounded-xl border border-outline-variant">
            <span className="font-body-sm text-[11px] text-black/60">Lighting</span>
            <span className="font-body-md text-xs sm:text-sm text-black font-semibold mt-0.5">
              Soft Daylight
            </span>
          </div>
          <div className="flex flex-col p-3 bg-surface-container-low rounded-xl border border-outline-variant">
            <span className="font-body-sm text-[11px] text-black/60">Frame Ratio</span>
            <span className="font-body-md text-xs sm:text-sm text-black font-semibold mt-0.5">
              {selectedAspect}
            </span>
          </div>
          <div className="flex flex-col p-3 bg-surface-container-low rounded-xl border border-outline-variant">
            <span className="font-body-sm text-[11px] text-black/60">Gallery</span>
            <span className="font-body-md text-xs sm:text-sm text-black font-semibold mt-0.5">
              {gallery.length} saved
            </span>
          </div>
        </div>
      </div>

      {/* Main Canvas Preview */}
      <div className="flex flex-col bg-surface rounded-2xl overflow-hidden border border-outline-variant group">
        <div className="flex items-center justify-between px-4 py-3 bg-surface-container-low border-b border-outline-variant">
          <div className="flex items-center gap-2 min-w-0">
            <span className="material-symbols-outlined text-primary text-[18px]">photo_camera</span>
            <span className="font-body-md text-xs sm:text-sm text-black font-semibold truncate max-w-[200px] sm:max-w-md">
              {activeImage.prompt}
            </span>
            <span className="bg-primary-container/70 text-primary px-2.5 py-0.5 rounded-full text-[11px] font-medium shrink-0">
              {activeImage.style}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => setLightboxOpen(true)}
              className="p-1.5 rounded-lg text-black/65 hover:text-black hover:bg-surface-container transition-colors"
              title="Expand image"
            >
              <span className="material-symbols-outlined text-[18px]">fullscreen</span>
            </button>
            <button
              onClick={() => handleDownloadImage(activeImage.url, activeImage.prompt)}
              className="p-1.5 rounded-lg text-black/65 hover:text-black hover:bg-surface-container transition-colors"
              title="Save image"
            >
              <span className="material-symbols-outlined text-[18px]">download</span>
            </button>
            <button
              onClick={() => handleCopyPrompt(activeImage.enhancedPrompt || activeImage.prompt)}
              className="p-1.5 rounded-lg text-black/65 hover:text-black hover:bg-surface-container transition-colors"
              title="Copy description"
            >
              <span className="material-symbols-outlined text-[18px]">content_copy</span>
            </button>
          </div>
        </div>

        <div className="relative w-full bg-[#f0ede6] flex items-center justify-center min-h-[320px] sm:min-h-[440px] max-h-[580px] overflow-hidden">
          {isGenerating && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-surface/85 backdrop-blur-xs space-y-3">
              <div className="relative flex items-center justify-center">
                <span className="w-11 h-11 rounded-full border-2 border-primary/25 border-t-primary animate-spin" />
                <span className="material-symbols-outlined text-primary text-[20px] absolute">
                  palette
                </span>
              </div>
              <div className="text-center">
                <span className="font-body-md text-sm text-primary font-medium">
                  Creating your image...
                </span>
                <p className="text-black/65 text-xs mt-0.5">
                  Shaping light, texture, and composition
                </p>
              </div>
            </div>
          )}

          <img
            src={activeImage.url}
            alt={activeImage.prompt}
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain max-h-[540px] transition-transform duration-300 group-hover:scale-[1.006]"
            onError={(e) => {
              const img = e.currentTarget;
              if (img.dataset.fallbackApplied) return;
              img.dataset.fallbackApplied = 'true';
              img.src = calmInteriorImg;
            }}
          />
        </div>

        <div className="p-4 bg-surface-container-low border-t border-outline-variant">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <span className="font-body-sm text-xs text-black/60 font-medium">
                Description · {activeImage.aspectRatio}
              </span>
              <p className="font-body-sm text-xs sm:text-sm text-black leading-relaxed">
                {activeImage.enhancedPrompt || activeImage.prompt}
              </p>
            </div>
            <button
              onClick={() => onOpenChatWithPrompt(`Suggest calm styling refinements for: "${activeImage.prompt}"`)}
              className="px-3 py-1.5 rounded-xl bg-surface hover:bg-surface-container text-primary text-xs font-medium flex items-center gap-1.5 transition-colors border border-outline-variant shrink-0"
            >
              <span className="material-symbols-outlined text-[16px]">chat_bubble_outline</span>
              <span className="hidden sm:inline">Ask Aven</span>
            </button>
          </div>
        </div>
      </div>

      {/* Ask Aven Styling Assistant */}
      <div className="rounded-2xl bg-surface p-4 sm:p-5 border border-outline-variant space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-primary-container flex items-center justify-center text-primary">
              <span className="material-symbols-outlined text-[17px]">chat_bubble_outline</span>
            </div>
            <div>
              <span className="font-headline-sm text-sm sm:text-base text-black font-semibold">
                Ask Aven
              </span>
              <p className="font-body-sm text-xs text-black/60">
                Get gentle ideas on lighting, materials, and composition
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center rounded-xl bg-surface-container-low p-1.5 border border-outline-variant focus-within:border-primary">
          <span className="material-symbols-outlined text-black/50 ml-2 text-[19px]">search</span>
          <input
            className="w-full bg-transparent px-2.5 text-black font-body-sm text-sm placeholder:text-black/45 focus:outline-none min-w-0"
            value={askInput}
            onChange={(e) => setAskInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleAskQuery();
            }}
            placeholder="Ask about natural lighting, materials, color tones, or composition..."
            type="text"
          />
          <div className="flex items-center gap-1">
            <button
              onClick={toggleVoice}
              aria-label="Voice input"
              title="Voice input"
              className={`w-9 h-9 rounded-lg flex items-center justify-center transition-all ${
                isVoiceActive
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface text-black/70 hover:text-primary border border-outline-variant'
              }`}
              type="button"
            >
              <span className="material-symbols-outlined text-[18px]">mic</span>
            </button>
            <button
              onClick={() => handleAskQuery()}
              disabled={isAsking || !askInput.trim()}
              className="h-9 px-3.5 rounded-lg bg-primary text-on-primary text-xs font-semibold flex items-center gap-1 hover:opacity-90 active:scale-95 transition-all disabled:opacity-45"
              type="button"
            >
              <span>{isAsking ? '...' : 'Ask'}</span>
              <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
            </button>
          </div>
        </div>

        {briefingText && (
          <div className="pt-3 border-t border-outline-variant bg-surface-container-low rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-body-sm text-xs text-primary font-semibold">
                Aven Suggestion
              </span>
              <button
                type="button"
                onClick={() => setBriefingText('')}
                className="text-black/50 hover:text-black"
                aria-label="Close response"
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            </div>

            <p className="font-headline-md text-base leading-relaxed text-black italic">
              {briefingText}
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-outline-variant">
              <button
                onClick={() => {
                  const cleaned = briefingText.replace(/^[“"]|[”"]$/g, '');
                  setPromptInput(cleaned);
                  onTriggerToast('Copied suggestion into image prompt.');
                }}
                className="px-3 py-1.5 rounded-lg bg-surface hover:bg-surface-container text-primary text-xs font-medium flex items-center gap-1.5 transition-colors border border-outline-variant"
                type="button"
              >
                <span className="material-symbols-outlined text-[14px]">content_paste</span>
                <span>Use as Prompt</span>
              </button>
              <button
                onClick={() => onOpenChatWithPrompt(`Share visual composition ideas for: ${briefingText}`)}
                className="px-3 py-1.5 rounded-lg bg-surface hover:bg-surface-container text-black text-xs font-medium flex items-center gap-1.5 transition-colors border border-outline-variant"
                type="button"
              >
                <span className="material-symbols-outlined text-[14px]">chat_bubble_outline</span>
                <span>Continue in Chat</span>
              </button>
              <button
                onClick={() => handleGenerateImage(promptInput)}
                className="px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-medium flex items-center gap-1.5 transition-all"
                type="button"
              >
                <span className="material-symbols-outlined text-[14px]">brush</span>
                <span>Create Image</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create New Image Card */}
      <div className="flex flex-col bg-surface rounded-2xl p-4 sm:p-5 space-y-4 border border-outline-variant">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-[20px]">brush</span>
            <h3 className="font-headline-md text-xl text-black font-normal">
              Create New Image
            </h3>
          </div>

          <button
            onClick={() => setEnhancePrompt(!enhancePrompt)}
            className={`px-3 py-1 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors border ${
              enhancePrompt
                ? 'bg-primary-container/70 text-primary border-primary/30'
                : 'bg-surface-container-low text-black/70 border-outline-variant'
            }`}
            title="Gently enrich your description with natural light and texture details"
          >
            <span className="material-symbols-outlined text-[14px]">auto_fix_high</span>
            <span>Soft Detail Enhancer: {enhancePrompt ? 'On' : 'Off'}</span>
          </button>
        </div>

        <div className="flex items-center gap-2 bg-surface-container-low rounded-full p-1.5 pl-3.5 border border-outline-variant focus-within:border-primary">
          <span className="material-symbols-outlined text-primary text-[19px]">palette</span>

          <input
            type="text"
            value={promptInput}
            onChange={(e) => setPromptInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleGenerateImage();
            }}
            placeholder="Describe a calm room, ceramic sculpture, garden, or quiet landscape..."
            disabled={isGenerating}
            className="flex-1 bg-transparent text-black placeholder:text-black/45 font-body-md text-sm focus:outline-none min-w-0 px-2"
          />

          <button
            onClick={() => handleGenerateImage()}
            disabled={isGenerating || !promptInput.trim()}
            className="flex items-center gap-1.5 bg-primary text-on-primary px-4 py-2 rounded-full text-xs font-semibold hover:opacity-90 active:scale-95 transition-all shrink-0 disabled:opacity-45"
          >
            <span>{isGenerating ? 'Creating...' : 'Create'}</span>
            <span className="material-symbols-outlined text-[16px]">brush</span>
          </button>
        </div>

        {/* Style Selector */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-body-sm text-xs font-medium text-black/70">Style</span>
            <span className="font-body-sm text-xs text-primary font-medium">{selectedStyle}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
            {PRESET_STYLES.map((style) => (
              <button
                key={style.id}
                onClick={() => setSelectedStyle(style.id)}
                className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-center transition-all ${
                  selectedStyle === style.id
                    ? 'bg-primary-container/70 border-primary text-primary font-semibold'
                    : 'bg-surface-container-low hover:bg-surface-container border-outline-variant text-black/75 hover:text-black'
                }`}
              >
                <span className="material-symbols-outlined text-[20px] mb-1 text-primary">
                  {style.icon}
                </span>
                <span className="font-body-sm text-xs font-medium leading-tight">
                  {style.label}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Aspect Ratio Selector */}
        <div className="space-y-2">
          <span className="font-body-sm text-xs font-medium text-black/70">Format</span>
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
            {ASPECT_RATIOS.map((ar) => (
              <button
                key={ar.id}
                onClick={() => setSelectedAspect(ar.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs transition-all border shrink-0 ${
                  selectedAspect === ar.id
                    ? 'bg-secondary-container border-secondary text-secondary font-semibold'
                    : 'bg-surface-container-low hover:bg-surface-container border-outline-variant text-black/75 hover:text-black'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">{ar.icon}</span>
                <span>{ar.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Studio Gallery History */}
      <div className="flex flex-col bg-surface rounded-2xl p-4 sm:p-5 space-y-3 border border-outline-variant">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-[20px]">collections</span>
            <h4 className="font-headline-sm text-base text-black font-semibold">
              Gallery ({gallery.length})
            </h4>
          </div>
          <span className="font-body-sm text-xs text-black/65">
            Select an image to view
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {gallery.map((item) => {
            const isSelected = activeImage.id === item.id;
            return (
              <div
                key={item.id}
                onClick={() => setActiveImage(item)}
                className={`group relative rounded-xl overflow-hidden cursor-pointer border transition-all duration-200 aspect-video bg-[#f0ede6] ${
                  isSelected
                    ? 'border-primary ring-2 ring-primary/30'
                    : 'border-outline-variant hover:border-primary/50'
                }`}
              >
                <img
                  src={item.url}
                  alt={item.prompt}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (img.dataset.fallbackApplied) return;
                    img.dataset.fallbackApplied = 'true';
                    img.src = calmInteriorImg;
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity p-2.5 flex flex-col justify-end">
                  <span className="font-body-sm text-xs text-white truncate font-medium">
                    {item.prompt}
                  </span>
                  <span className="font-body-sm text-[10px] text-white/85">
                    {item.style} · {item.aspectRatio}
                  </span>
                </div>
                {isSelected && (
                  <div className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-primary flex items-center justify-center text-white">
                    <span className="material-symbols-outlined text-[12px] font-bold">check</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Fullscreen Lightbox Modal */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/70 backdrop-blur-xs animate-in fade-in"
          onClick={() => setLightboxOpen(false)}
        >
          <div
            className="relative max-w-5xl w-full bg-surface rounded-2xl overflow-hidden border border-outline-variant shadow-2xl flex flex-col max-h-[92vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 bg-surface-container-low border-b border-outline-variant">
              <div className="flex items-center gap-2 min-w-0">
                <span className="material-symbols-outlined text-primary text-[20px]">
                  palette
                </span>
                <span className="font-headline-sm text-sm sm:text-base text-black font-semibold truncate">
                  {activeImage.prompt}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleDownloadImage(activeImage.url, activeImage.prompt)}
                  className="px-3 py-1 rounded-lg bg-primary text-on-primary text-xs font-semibold flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[16px]">download</span>
                  <span>Save</span>
                </button>
                <button
                  onClick={() => setLightboxOpen(false)}
                  className="p-1 rounded-lg text-black/60 hover:text-black hover:bg-surface-container"
                >
                  <span className="material-symbols-outlined text-[20px]">close</span>
                </button>
              </div>
            </div>

            <div className="flex-1 bg-[#f0ede6] flex items-center justify-center p-3 overflow-auto">
              <img
                src={activeImage.url}
                alt={activeImage.prompt}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-[75vh] object-contain rounded-lg"
                onError={(e) => {
                  const img = e.currentTarget;
                  if (img.dataset.fallbackApplied) return;
                  img.dataset.fallbackApplied = 'true';
                  img.src = calmInteriorImg;
                }}
              />
            </div>

            <div className="px-4 py-2.5 bg-surface-container-low border-t border-outline-variant flex flex-wrap items-center justify-between gap-2 font-body-sm text-xs text-black/75">
              <span>{activeImage.enhancedPrompt || activeImage.prompt}</span>
              <span className="text-primary font-medium">
                {activeImage.style} · {activeImage.aspectRatio}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
