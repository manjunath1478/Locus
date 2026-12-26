import React, { useState, useEffect, useRef } from 'react';
import { safeJsonParse } from '@/lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Pin, PinOff, Plus, Grid, Trash2, Image, Link2, Upload, RefreshCw, 
  Sparkles, Check, Type, ArrowUpRight, Palette, Layers, HelpCircle, Flame, EyeOff
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { GlassCard } from '@/components/GlassCard';
import { GlowButton } from '@/components/GlowButton';
import { cn } from '@/lib/utils';

// Sticky Note Data Interface
interface StickyNote {
  id: string;
  text: string;
  color: 'yellow' | 'pink' | 'blue' | 'green' | 'orange' | 'purple';
  textColor?: string; // Curated writing ink color
  x: number;
  y: number;
  priority: 'High' | 'Medium' | 'Low';
  pinned: boolean;
  fontFamily: 'caveat' | 'architects';
  zIndex: number;
  rotation: number;
}

// Background Theme Configuration
interface WallBg {
  id: string;
  name: string;
  type: 'preset' | 'custom';
  bgClass?: string;
  imageUrl?: string;
}

// Curated Visual Ink Colors
const INK_COLORS = [
  { id: 'classic-dark', name: 'Ink Navy', hex: '#0f172a' }, // Default Slate 900
  { id: 'pure-black', name: 'Carbon Black', hex: '#000000' }, 
  { id: 'royal-blue', name: 'Royal Blue', hex: '#1d4ed8' }, // Blue 700
  { id: 'scarlet-red', name: 'Crimson Scarlet', hex: '#b91c1c' }, // Red 700
  { id: 'forest-green', name: 'Forest Green', hex: '#15803d' }, // Green 700
  { id: 'grape-purple', name: 'Grape Purple', hex: '#7e22ce' }, // Purple 700
];

// Realistic Paper Swatches
const COLOR_THEMES = {
  yellow: {
    bg: "bg-[#fef9c3]", 
    border: "border-yellow-200",
    text: "text-amber-950",
    placeholder: "placeholder-amber-700/40",
    swatch: "bg-[#fef9c3] border-yellow-400",
    shadow: "shadow-[0_8px_20px_rgba(234,179,8,0.12)]",
    glow: "shadow-[0_0_20px_rgba(234,179,8,0.3)]",
    accent: "bg-amber-500",
    toolbar: "bg-amber-500/10 text-amber-900 border-amber-500/20",
    badge: "bg-amber-500/20 text-amber-900 border-amber-500/30",
  },
  pink: {
    bg: "bg-[#fce7f3]", 
    border: "border-pink-200",
    text: "text-pink-950",
    placeholder: "placeholder-pink-700/40",
    swatch: "bg-[#fce7f3] border-pink-400",
    shadow: "shadow-[0_8px_20px_rgba(236,72,153,0.12)]",
    glow: "shadow-[0_0_20px_rgba(236,72,153,0.3)]",
    accent: "bg-pink-500",
    toolbar: "bg-pink-500/10 text-pink-900 border-pink-500/20",
    badge: "bg-pink-500/20 text-pink-900 border-pink-500/30",
  },
  blue: {
    bg: "bg-[#e0f2fe]", 
    border: "border-sky-200",
    text: "text-sky-950",
    placeholder: "placeholder-sky-700/40",
    swatch: "bg-[#e0f2fe] border-sky-400",
    shadow: "shadow-[0_8px_20px_rgba(14,165,233,0.12)]",
    glow: "shadow-[0_0_20px_rgba(14,165,233,0.3)]",
    accent: "bg-sky-500",
    toolbar: "bg-sky-500/10 text-sky-900 border-sky-500/20",
    badge: "bg-sky-500/20 text-sky-900 border-sky-500/30",
  },
  green: {
    bg: "bg-[#dcfce7]", 
    border: "border-emerald-200",
    text: "text-emerald-950",
    placeholder: "placeholder-emerald-700/40",
    swatch: "bg-[#dcfce7] border-emerald-400",
    shadow: "shadow-[0_8px_20px_rgba(16,185,129,0.12)]",
    glow: "shadow-[0_0_20px_rgba(16,185,129,0.3)]",
    accent: "bg-emerald-500",
    toolbar: "bg-emerald-500/10 text-emerald-900 border-emerald-500/20",
    badge: "bg-emerald-500/20 text-emerald-900 border-emerald-500/30",
  },
  orange: {
    bg: "bg-[#ffedd5]", 
    border: "border-orange-200",
    text: "text-orange-950",
    placeholder: "placeholder-orange-700/40",
    swatch: "bg-[#ffedd5] border-orange-400",
    shadow: "shadow-[0_8px_20px_rgba(249,115,22,0.12)]",
    glow: "shadow-[0_0_20px_rgba(249,115,22,0.3)]",
    accent: "bg-orange-500",
    toolbar: "bg-orange-500/10 text-orange-900 border-orange-500/20",
    badge: "bg-orange-500/20 text-orange-900 border-orange-500/30",
  },
  purple: {
    bg: "bg-[#f3e8ff]", 
    border: "border-purple-200",
    text: "text-purple-950",
    placeholder: "placeholder-purple-700/40",
    swatch: "bg-[#f3e8ff] border-purple-400",
    shadow: "shadow-[0_8px_20px_rgba(168,85,247,0.12)]",
    glow: "shadow-[0_0_20px_rgba(168,85,247,0.3)]",
    accent: "bg-purple-500",
    toolbar: "bg-purple-500/10 text-purple-900 border-purple-500/20",
    badge: "bg-purple-500/20 text-purple-900 border-purple-500/30",
  },
};

const PRESET_BGS: WallBg[] = [
  { 
    id: 'corkboard', 
    name: 'Corkboard Slate', 
    type: 'preset', 
    bgClass: "bg-[#18110b] bg-[radial-gradient(#2d1e12_1.5px,transparent_1.5px)] [background-size:16px_16px] shadow-[inset_0_0_120px_rgba(0,0,0,0.9)]" 
  },
  { 
    id: 'mahogany', 
    name: 'Warm Mahogany', 
    type: 'preset', 
    bgClass: "bg-gradient-to-br from-[#120703] via-[#221008] to-[#0c0402] bg-[linear-gradient(rgba(255,255,255,0.01)_50%,_rgba(0,0,0,0.1)_50%)] [background-size:100%_4px] shadow-[inset_0_0_140px_rgba(0,0,0,0.95)]" 
  },
  { 
    id: 'blueprint', 
    name: 'Aesthetic Blueprint', 
    type: 'preset', 
    bgClass: "bg-[#0b172a] bg-[linear-gradient(to_right,#1d3557_1px,transparent_1px),linear-gradient(to_bottom,#1d3557_1px,transparent_1px)] [background-size:32px_32px] shadow-[inset_0_0_90px_rgba(0,0,0,0.75)]" 
  },
  { 
    id: 'space', 
    name: 'Nebula Space', 
    type: 'preset', 
    bgClass: "bg-[#020008] bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-purple-950/25 via-indigo-950/15 to-[#020008] shadow-[inset_0_0_100px_rgba(0,0,0,0.85)]" 
  },
  { 
    id: 'matte', 
    name: 'Minimalist Matte', 
    type: 'preset', 
    bgClass: "bg-[#08080a] bg-[radial-gradient(#18181b_1.2px,transparent_1.2px)] [background-size:24px_24px] shadow-[inset_0_0_90px_rgba(0,0,0,0.75)]" 
  },
];

export function StickyWalls() {
  const { user, guestUser, isGuest } = useAuth();
  const currentUserId = user?.id || guestUser?.id || 'guest_default';
  
  const notesStorageKey = `studyvibe_sticky_notes_${currentUserId}`;
  const bgStorageKey = `studyvibe_sticky_wall_bg_${currentUserId}`;
  
  const boardRef = useRef<HTMLDivElement>(null);
  
  // Board states
  const [notes, setNotes] = useState<StickyNote[]>([]);
  const [selectedBg, setSelectedBg] = useState<WallBg>(PRESET_BGS[0]);
  const [maxZIndex, setMaxZIndex] = useState(10);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkIsMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };
    checkIsMobile();
    window.addEventListener('resize', checkIsMobile);
    return () => window.removeEventListener('resize', checkIsMobile);
  }, []);
  
  // Menu Popup dropdown active states
  const [activeMenu, setActiveMenu] = useState<{ noteId: string, type: 'colors' | 'inks' | 'rotation' } | null>(null);

  // UI input states for custom background
  const [showBgPopup, setShowBgPopup] = useState(false);
  const [customBgUrl, setCustomBgUrl] = useState('');
  const [activeTab, setActiveTab] = useState<'presets' | 'custom'>('presets');
  
  // File upload input ref
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Helper to dynamically calculate left safety boundary based on AppLayout's sidebar space
  const getLeftMargin = () => {
    if (window.innerWidth < 768) return 20;
    const main = document.querySelector('main');
    if (main) {
      const style = window.getComputedStyle(main);
      const padLeft = parseFloat(style.paddingLeft);
      return padLeft > 0 ? padLeft + 15 : 120; // 15px extra buffer to keep notes perfectly clean of sidebar
    }
    return 120;
  };

  // 1. Initial State Loading & Privacy Guard (Scrubbed Login Init)
  useEffect(() => {
    // Determine active background configuration
    const savedBg = localStorage.getItem(bgStorageKey);
    if (savedBg) {
      setSelectedBg(safeJsonParse(savedBg, PRESET_BGS[0]));
    } else {
      setSelectedBg(PRESET_BGS[0]);
    }

    // Determine initial notes selection
    const savedNotes = localStorage.getItem(notesStorageKey);
    if (savedNotes) {
      const parsed = safeJsonParse<StickyNote[]>(savedNotes, []);
      setNotes(parsed);
      if (parsed.length > 0) {
        const maxZ = Math.max(...parsed.map((n: StickyNote) => n.zIndex || 10));
        setMaxZIndex(maxZ);
      }
    } else {
      // If user is a LOGGED-IN account, force a completely blank initial slate (0 demo data)
      if (!isGuest && user) {
        setNotes([]);
        localStorage.setItem(notesStorageKey, JSON.stringify([]));
      } else {
        // If guest, seed exactly 3 informative, fully-functional sticky note guides
        const seedLeft = getLeftMargin();
        const guestSeed: StickyNote[] = [
          {
            id: 'guide-1',
            text: "✨ Drag Me Anywhere!\n\nGrab me and drag me around this visual pinboard workspace.\n\nDouble click any empty board background space to quickly spawn a new custom note!",
            color: 'yellow',
            x: seedLeft + 10,
            y: 180,
            priority: 'Medium',
            pinned: false,
            fontFamily: 'caveat',
            zIndex: 11,
            rotation: -1.5,
          },
          {
            id: 'guide-2',
            text: "📌 Pin To Lock!\n\nToggle the Pin icon in the top right toolbar to pushpin lock me in place.\n\nLocked notes will ignore dragging interactions completely until you unpin them!",
            color: 'pink',
            x: seedLeft + 280,
            y: 150,
            priority: 'Low',
            pinned: true,
            fontFamily: 'architects',
            zIndex: 12,
            rotation: 0,
          },
          {
            id: 'guide-3',
            text: "🔥 Custom Rotations & Inks!\n\nAdjust the rotation slider to tilt me. Choose custom text ink colors like Royal Blue or Crimson Scarlet!\n\nChange priorities or click 'Organize Board' to tidy up!",
            color: 'blue',
            textColor: '#b91c1c', // Crimson text default
            x: seedLeft + 150,
            y: 450,
            priority: 'High',
            pinned: false,
            fontFamily: 'caveat',
            zIndex: 13,
            rotation: 6,
          }
        ];
        setNotes(guestSeed);
        setMaxZIndex(13);
        localStorage.setItem(notesStorageKey, JSON.stringify(guestSeed));
      }
    }
  }, [notesStorageKey, bgStorageKey, isGuest, user]);

  // Global listener to close popups when clicking outside
  useEffect(() => {
    const handleGlobalClick = () => {
      setActiveMenu(null);
    };
    window.addEventListener('click', handleGlobalClick);
    return () => window.removeEventListener('click', handleGlobalClick);
  }, []);

  // Helper to persist note updates
  const saveNotes = (updatedNotes: StickyNote[]) => {
    setNotes(updatedNotes);
    localStorage.setItem(notesStorageKey, JSON.stringify(updatedNotes));
  };

  // Helper to persist background changes
  const saveBg = (bgConfig: WallBg) => {
    setSelectedBg(bgConfig);
    localStorage.setItem(bgStorageKey, JSON.stringify(bgConfig));
  };

  // 2. Add Note Handler
  const addStickyNote = (x: number = 120, y: number = 180) => {
    const nextZ = maxZIndex + 1;
    setMaxZIndex(nextZ);
    
    // Custom colors selection
    const colors: ('yellow' | 'pink' | 'blue' | 'green' | 'orange' | 'purple')[] = 
      ['yellow', 'pink', 'blue', 'green', 'orange', 'purple'];
    const randomColor = colors[Math.floor(Math.random() * colors.length)];
    
    // Micro-rotation for physical paper realism
    const randomRotation = Number((Math.random() * 6 - 3).toFixed(2)); // angle between -3deg and 3deg

    const newNote: StickyNote = {
      id: `note-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      text: '',
      color: randomColor,
      x,
      y,
      priority: 'Medium',
      pinned: false,
      fontFamily: 'caveat',
      zIndex: nextZ,
      rotation: randomRotation
    };

    saveNotes([...notes, newNote]);
  };

  // 3. Double-Click Spawning Handler
  const handleBoardDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target !== boardRef.current) return;
    
    const rect = boardRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left - 120; // subtracting half card width (120px)
    const y = e.clientY - rect.top - 120;  // subtracting half card height (120px)
    
    const minX = getLeftMargin();
    // Bounds limit checking
    const boundedX = Math.max(minX, Math.min(x, rect.width - 260));
    const boundedY = Math.max(20, Math.min(y, rect.height - 280));
    
    addStickyNote(boundedX, boundedY);
  };

  // 4. Raise Z Index Focus Handler
  const focusNote = (id: string) => {
    const nextZ = maxZIndex + 1;
    setMaxZIndex(nextZ);
    
    const updated = notes.map(note => {
      if (note.id === id) {
        return { ...note, zIndex: nextZ };
      }
      return note;
    });
    saveNotes(updated);
  };

  // 5. Update Note Position on Drag End
  const handleDragEnd = (id: string, info: any) => {
    const note = notes.find(n => n.id === id);
    if (!note) return;

    const updatedX = note.x + info.offset.x;
    const updatedY = note.y + info.offset.y;

    if (boardRef.current) {
      const rect = boardRef.current.getBoundingClientRect();
      const minX = getLeftMargin();
      const boundedX = Math.max(minX, Math.min(updatedX, rect.width - 250));
      const boundedY = Math.max(10, Math.min(updatedY, rect.height - 250));

      const updated = notes.map(n => {
        if (n.id === id) {
          return { ...n, x: boundedX, y: boundedY };
        }
        return n;
      });
      saveNotes(updated);
    }
  };

  // 6. Delete Handler
  const deleteNote = (id: string) => {
    const filtered = notes.filter(n => n.id !== id);
    saveNotes(filtered);
  };

  // 7. Update Note Property
  const updateNoteProperty = <K extends keyof StickyNote>(id: string, key: K, value: StickyNote[K]) => {
    const updated = notes.map(n => {
      if (n.id === id) {
        return { 
          ...n, 
          [key]: value
        };
      }
      return n;
    });
    saveNotes(updated);
  };

  // Toggle dropdown popup menus on cards safely
  const toggleMenu = (noteId: string, type: 'colors' | 'inks' | 'rotation') => {
    if (activeMenu && activeMenu.noteId === noteId && activeMenu.type === type) {
      setActiveMenu(null);
    } else {
      setActiveMenu({ noteId, type });
    }
  };

  // 8. Auto-Arrangement ("Organize Board" Grid Arithmetic - PINNED Notes remain completely untouched, unpinned placed without overlaps)
  const organizeBoard = () => {
    if (notes.length === 0) return;
    if (!boardRef.current) return;

    const boardWidth = boardRef.current.getBoundingClientRect().width;
    const minX = getLeftMargin() + 10;
    const cardWidth = 260; // 240px width + 20px padding margins
    const cardHeight = 290;
    const noteWidth = 240;
    const noteHeight = 260;
    
    // Fit columns dynamically based on container size
    const cols = Math.max(1, Math.floor((boardWidth - minX - 30) / cardWidth));
    
    // Helper to check if two rects overlap
    const isOverlapping = (
      x1: number, y1: number, w1: number, h1: number,
      x2: number, y2: number, w2: number, h2: number
    ) => {
      return !(x1 + w1 <= x2 || x1 >= x2 + w2 || y1 + h1 <= y2 || y1 >= y2 + h2);
    };

    // Seed placedPositions with pinned notes' exact positions to treat them as obstacles
    const placedPositions = notes.filter(n => n.pinned).map(n => ({ x: n.x, y: n.y }));

    let slotIndex = 0;
    const updated = notes.map((note) => {
      // Pinned notes DO NOT get organized or modified at all
      if (note.pinned) {
        return note;
      }
      
      let foundSlot = false;
      let finalX = note.x;
      let finalY = note.y;

      while (!foundSlot) {
        const col = slotIndex % cols;
        const row = Math.floor(slotIndex / cols);
        const slotX = minX + col * cardWidth;
        const slotY = 180 + row * cardHeight; // Starts lower down to clear the absolute toolbar overlay

        // Check if this slot overlaps with any already placed note (pinned or unpinned)
        const hasOverlap = placedPositions.some((p) =>
          isOverlapping(slotX, slotY, noteWidth, noteHeight, p.x, p.y, noteWidth, noteHeight)
        );

        if (!hasOverlap) {
          finalX = slotX;
          finalY = slotY;
          foundSlot = true;
          placedPositions.push({ x: slotX, y: slotY });
        }
        slotIndex++;
      }

      return {
        ...note,
        x: finalX,
        y: finalY,
        rotation: note.rotation // Keep original rotation!
      };
    });
    saveNotes(updated);
  };

  // 9. Clear Board Action
  const clearBoard = () => {
    let isConfirmed = true;
    try {
      const inIframe = window.self !== window.top;
      if (!inIframe) {
        isConfirmed = window.confirm("Are you sure you want to clean off all sticky notes from your workspace?");
      }
    } catch (err) {
      isConfirmed = true;
    }
    if (isConfirmed) {
      saveNotes([]);
    }
  };

  // 10. Background File Uploader Handler
  const handleBgFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      if (base64) {
        const bgConfig: WallBg = {
          id: `custom-file-${Date.now()}`,
          name: 'Uploaded Desk',
          type: 'custom',
          imageUrl: base64
        };
        saveBg(bgConfig);
        setShowBgPopup(false);
      }
    };
    reader.readAsDataURL(file);
  };

  // 11. Background Image URL Link Handler
  const handleBgUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customBgUrl.trim()) return;

    const bgConfig: WallBg = {
      id: `custom-url-${Date.now()}`,
      name: 'Custom Wallpaper',
      type: 'custom',
      imageUrl: customBgUrl.trim()
    };
    saveBg(bgConfig);
    setCustomBgUrl('');
    setShowBgPopup(false);
  };

  // Build the inline background styles
  const getBoardStyle = () => {
    if (selectedBg.type === 'custom' && selectedBg.imageUrl) {
      return {
        backgroundImage: `url(${selectedBg.imageUrl})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat'
      };
    }
    return {};
  };

  return (
    <div className="absolute inset-0 w-full h-full flex flex-col overflow-hidden select-none">
      
      {/* Immersive Background Canvas spanning edge-to-edge */}
      <div 
        ref={boardRef}
        onDoubleClick={handleBoardDoubleClick}
        style={getBoardStyle()}
        className={cn(
          "absolute inset-0 w-full h-full transition-all duration-500 overflow-hidden z-0",
          selectedBg.type === 'preset' ? selectedBg.bgClass : ""
        )}
      >
        
        {/* Dynamic Glowing Backdrop Blobs for Nebula Space template */}
        {selectedBg.id === 'space' && (
          <>
            <div className="absolute top-[20%] left-[10%] w-[30%] aspect-square rounded-full bg-purple-600/10 blur-[120px] pointer-events-none" />
            <div className="absolute bottom-[10%] right-[15%] w-[40%] aspect-square rounded-full bg-blue-600/10 blur-[130px] pointer-events-none" />
          </>
        )}

        {/* Subtle Watermark hint display when board is empty */}
        {notes.length === 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-8 select-none pointer-events-none z-10">
            <div className="w-16 h-16 rounded-full bg-white/5 border border-white/10 flex items-center justify-center mb-4 text-gray-400/80">
              <Plus className="w-8 h-8 opacity-30" />
            </div>
            <h3 className="text-lg font-medium text-gray-200">Your Sticky Wall is Empty</h3>
            <p className="text-xs text-gray-500 mt-2 max-w-sm">
              Double-click anywhere on the wallpaper desk or click <strong>'Add Note'</strong> to stick your thoughts!
            </p>
          </div>
        )}

        {/* Sticky Notes Render Engine */}
        <AnimatePresence>
          {notes.map((note) => {
            const theme = COLOR_THEMES[note.color] || COLOR_THEMES.yellow;
            const isHighPriority = note.priority === 'High';
            const currentTextColor = note.textColor || undefined;
            
            return (
              <motion.div
                key={note.id}
                drag={!note.pinned}
                dragMomentum={false}
                dragElastic={0.02}
                dragConstraints={boardRef}
                onDragStart={() => focusNote(note.id)}
                onDragEnd={(_, info) => handleDragEnd(note.id, info)}
                onPointerDown={() => focusNote(note.id)}
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ 
                  scale: 1, 
                  opacity: 1,
                  x: note.x,
                  y: note.y,
                  rotate: note.rotation,
                  zIndex: note.zIndex
                }}
                exit={{ scale: 0.8, opacity: 0 }}
                transition={{ type: "spring", stiffness: 350, damping: 28 }}
                style={{ position: 'absolute', left: 0, top: 0 }}
                className={cn(
                  "w-60 min-h-64 rounded-lg p-3.5 relative flex flex-col justify-between border cursor-grab active:cursor-grabbing",
                  theme.bg,
                  theme.border,
                  theme.text,
                  isHighPriority 
                    ? "ring-2 ring-rose-550 shadow-[0_0_25px_rgba(244,63,94,0.35)]" 
                    : theme.shadow
                )}
              >
                
                {/* 1. Card Top Pin & Actions Toolbar */}
                <div className="flex items-center justify-between pb-2 border-b border-black/5 select-none relative">
                  
                  {/* Pushpin indicator visual decoration */}
                  {note.pinned ? (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        updateNoteProperty(note.id, 'pinned', false);
                      }}
                      className="absolute -top-6 left-[46%] -translate-x-1/2 z-30 transform hover:scale-110 active:scale-95 transition-transform duration-200 cursor-pointer outline-none"
                      title="Unpin Note"
                    >
                      <Pin className={cn(
                        "w-6.5 h-6.5 rotate-45 drop-shadow-[0_4px_3px_rgba(0,0,0,0.35)] fill-current",
                        isHighPriority ? 'text-rose-500' : 'text-amber-600'
                      )} />
                    </button>
                  ) : (
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        updateNoteProperty(note.id, 'pinned', true);
                      }}
                      className="opacity-0 group-hover:opacity-100 hover:opacity-100 p-1 rounded hover:bg-black/5 text-black/40 transition-opacity cursor-pointer"
                      title="Pin note to lock drag"
                    >
                      <PinOff className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {/* Left Side Quick Toggle Buttons */}
                  <div className="flex items-center gap-1 z-10">
                    {/* Font Type Toggle */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        updateNoteProperty(
                          note.id, 
                          'fontFamily', 
                          note.fontFamily === 'caveat' ? 'architects' : 'caveat'
                        );
                      }}
                      className="p-1 rounded hover:bg-black/5 text-black/50 hover:text-black/80 transition-colors cursor-pointer"
                      title="Toggle handwriting typography style"
                    >
                      <Type className="w-3.5 h-3.5" />
                    </button>

                    {/* Dynamic Rotation Slider Control */}
                    <div className="relative flex items-center">
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleMenu(note.id, 'rotation');
                        }}
                        className="p-1 rounded hover:bg-black/5 text-black/50 hover:text-black/80 transition-colors cursor-pointer"
                        title="Rotate Note"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                      
                      {/* Rotation Tooltip Slider overlay (Persistently Click Open, doesn't disappear on mouse leave) */}
                      {activeMenu && activeMenu.noteId === note.id && activeMenu.type === 'rotation' && (
                        <div 
                          onClick={(e) => e.stopPropagation()} // swallow click to keep open
                          className="absolute left-0 bottom-full mb-2 bg-white/95 backdrop-blur-md shadow-2xl border border-gray-200 rounded-xl p-2.5 flex flex-col w-36 z-50 animate-in fade-in slide-in-from-bottom-2 duration-150"
                        >
                          <div className="flex items-center justify-between text-[9px] font-mono text-gray-500 mb-1 select-none">
                            <span>Tilt Angle:</span>
                            <span className="font-bold text-brand-purple">{note.rotation}°</span>
                          </div>
                          <input
                            type="range"
                            min="-45"
                            max="45"
                            value={note.rotation}
                            onChange={(e) => updateNoteProperty(note.id, 'rotation', Number(e.target.value))}
                            className="w-full h-1 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-brand-purple"
                          />
                        </div>
                      )}
                    </div>

                    {/* Paper Theme Swatch Switcher */}
                    <div className="relative flex items-center">
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleMenu(note.id, 'colors');
                        }}
                        className="p-1 rounded hover:bg-black/5 text-black/50 hover:text-black/80 transition-colors cursor-pointer"
                        title="Change paper color"
                      >
                        <Palette className="w-3.5 h-3.5" />
                      </button>
                      
                      {/* Swatches Overlay Popup List (Persistently Click Open) */}
                      {activeMenu && activeMenu.noteId === note.id && activeMenu.type === 'colors' && (
                        <div 
                          onClick={(e) => e.stopPropagation()} // swallow click
                          className="absolute left-0 bottom-full mb-2 bg-white/95 backdrop-blur-md shadow-xl border border-gray-200 rounded-xl p-1.5 flex items-center gap-1 z-50 animate-in fade-in slide-in-from-bottom-2 duration-150"
                        >
                          {(Object.keys(COLOR_THEMES) as Array<keyof typeof COLOR_THEMES>).map((c) => (
                            <button
                              key={c}
                              onClick={() => {
                                updateNoteProperty(note.id, 'color', c);
                                setActiveMenu(null); // Auto close
                              }}
                              className={cn(
                                "w-4 h-4 rounded-full border border-black/20 transition-transform hover:scale-110 cursor-pointer",
                                COLOR_THEMES[c].swatch
                              )}
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Text Ink Color Selector */}
                    <div className="relative flex items-center">
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleMenu(note.id, 'inks');
                        }}
                        className="p-1 rounded hover:bg-black/5 text-black/50 hover:text-black/80 transition-colors cursor-pointer"
                        title="Change handwriting ink color"
                        style={{ color: currentTextColor }}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                      </button>
                      
                      {/* Inks Dropdown Selection list (Persistently Click Open) */}
                      {activeMenu && activeMenu.noteId === note.id && activeMenu.type === 'inks' && (
                        <div 
                          onClick={(e) => e.stopPropagation()} // swallow click
                          className="absolute left-0 bottom-full mb-2 bg-white/95 backdrop-blur-md shadow-xl border border-gray-200 rounded-xl p-1.5 flex items-center gap-1.5 z-50 animate-in fade-in slide-in-from-bottom-2 duration-150"
                        >
                          {INK_COLORS.map((ink) => (
                            <button
                              key={ink.id}
                              onClick={() => {
                                updateNoteProperty(note.id, 'textColor', ink.hex);
                                setActiveMenu(null); // Auto close
                              }}
                              className="w-4 h-4 rounded-full border border-black/20 transition-transform hover:scale-110 flex items-center justify-center cursor-pointer"
                              style={{ backgroundColor: ink.hex }}
                              title={ink.name}
                            >
                              {note.textColor === ink.hex && (
                                <Check className="w-2.5 h-2.5 text-white" />
                              )}
                            </button>
                          ))}
                          <button
                            onClick={() => {
                              updateNoteProperty(note.id, 'textColor', undefined);
                              setActiveMenu(null); // Auto close
                            }}
                            className="text-[8px] font-mono font-bold text-gray-500 hover:text-black hover:bg-black/5 px-1 rounded transition-colors cursor-pointer"
                            title="Reset to default theme ink"
                          >
                            Clear
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right Side Control Actions */}
                  <div className="flex items-center gap-1 z-10">
                    {/* Priority Toggle Badge */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        const priorities: ('High' | 'Medium' | 'Low')[] = ['Low', 'Medium', 'High'];
                        const currIndex = priorities.indexOf(note.priority);
                        const nextIndex = (currIndex + 1) % priorities.length;
                        updateNoteProperty(note.id, 'priority', priorities[nextIndex]);
                      }}
                      className={cn(
                        "px-1.5 py-0.5 rounded text-[8px] font-semibold border select-none transition-colors cursor-pointer",
                        theme.badge,
                        isHighPriority && "bg-rose-500/20 text-rose-800 border-rose-500/30"
                      )}
                      title="Cycle priority rating"
                    >
                      {note.priority}
                    </button>

                    {/* Trash Delete Action */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteNote(note.id);
                      }}
                      className="p-1 rounded hover:bg-rose-500/10 text-rose-900/60 hover:text-rose-600 transition-colors cursor-pointer"
                      title="Scrap Note"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* 2. Text Input Area (Visual Handwriting Sheet) */}
                <div className="flex-1 py-3 flex flex-col relative">
                  <textarea
                    value={note.text}
                    onChange={(e) => updateNoteProperty(note.id, 'text', e.target.value)}
                    placeholder="Jot down something beautiful..."
                    style={{ color: currentTextColor }}
                    spellCheck="false"
                    className={cn(
                      "w-full flex-1 bg-transparent border-none outline-none resize-none overflow-y-auto leading-relaxed focus:ring-0",
                      note.textColor ? "" : theme.placeholder,
                      note.fontFamily === 'caveat' 
                        ? 'font-caveat text-xl font-bold tracking-wide' 
                        : 'font-architects text-base tracking-normal font-medium'
                    )}
                  />
                </div>

                {/* 3. Priority glows or subtle status footer visual cues */}
                <div className="flex items-center justify-between text-[9px] opacity-40 font-mono mt-1 select-none border-t border-black/[0.03] pt-1">
                  <span>
                    {note.fontFamily === 'caveat' ? 'Handwritten' : 'Sketching'}
                  </span>
                  {isHighPriority && (
                    <span className="flex items-center gap-0.5 text-rose-700 font-bold">
                      <Flame className="w-2.5 h-2.5 fill-current animate-pulse" /> Urgent
                    </span>
                  )}
                </div>

              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {/* Floating Toolbar and Title Header Overlay */}
      <div className="relative z-10 p-2 md:p-4 w-full max-w-2xl mx-auto pointer-events-none">
        <GlassCard className="p-2.5 md:p-4 flex flex-col items-center justify-center gap-2 shadow-2xl border-white/10 pointer-events-auto bg-[#050510]/85 backdrop-blur-xl rounded-2xl">
          {/* Double Click Help Text */}
          <p className="text-[10px] md:text-xs text-gray-300 font-medium tracking-wide text-center uppercase opacity-90 select-none leading-normal">
            Double click anywhere on the empty desk board to stick thoughts!
          </p>

          {/* Global Operations: Single, clean line with horizontal overflow & smaller height */}
          <div className="flex items-center justify-start md:justify-center gap-1.5 md:gap-2.5 overflow-x-auto no-scrollbar flex-nowrap whitespace-nowrap py-0.5 max-w-full w-full">
            <button 
              onClick={() => {
                const seedLeft = getLeftMargin();
                addStickyNote(seedLeft + 30, 180);
              }}
              className="flex items-center gap-1 px-3 py-1.5 md:px-4 md:py-2 rounded-lg text-[10px] md:text-xs font-mono font-bold uppercase transition-all bg-brand-purple/15 text-white hover:bg-brand-purple/30 border border-brand-purple/30 glow-purple cursor-pointer active:scale-95"
            >
              <Plus className="w-3.5 h-3.5 text-brand-purple shrink-0" />
              <span>Add Note</span>
            </button>
 
            <button 
              onClick={organizeBoard}
              className="flex items-center gap-1 px-3 py-1.5 md:px-4 md:py-2 rounded-lg text-[10px] md:text-xs font-mono font-bold uppercase transition-all bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/25 cursor-pointer active:scale-95"
              title="Arrange all sticky notes into a beautiful, tidy grid"
            >
              <Grid className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>Organize Board</span>
            </button>
 
            <button 
              onClick={() => setShowBgPopup(true)}
              className="flex items-center gap-1 px-3 py-1.5 md:px-4 md:py-2 rounded-lg text-[10px] md:text-xs font-mono font-bold uppercase transition-all bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 hover:bg-cyan-500/25 cursor-pointer active:scale-95"
              title="Set immersive physical desk backgrounds or custom wallpapers"
            >
              <Image className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span>Set Backdrop</span>
            </button>
 
            {notes.length > 0 && (
              <button 
                onClick={clearBoard}
                className="flex items-center gap-1 px-3 py-1.5 md:px-4 md:py-2 rounded-lg text-[10px] md:text-xs font-mono font-bold uppercase transition-all bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 cursor-pointer active:scale-95"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>Clear board</span>
              </button>
            )}
          </div>
        </GlassCard>
      </div>

      {/* Background Selector Settings Popup Modal */}
      <AnimatePresence>
        {showBgPopup && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="w-full max-w-lg glass-panel bg-[#09090e]/95 border border-white/10 p-6 rounded-[28px] shadow-[0_30px_60px_rgba(0,0,0,0.8)] pointer-events-auto"
            >
              <div className="flex items-center justify-between pb-4 border-b border-white/5 animate-in fade-in duration-100">
                <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                  <Palette className="w-5 h-5 text-brand-purple" />
                  Choose Board Backdrop
                </h3>
                <button
                  onClick={() => setShowBgPopup(false)}
                  className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
                >
                  <EyeOff className="w-5 h-5" />
                </button>
              </div>

              {/* Popup Navigation Tabs */}
              <div className="flex items-center gap-2 mt-4 p-1 rounded-xl bg-white/5 border border-white/5">
                <button
                  onClick={() => setActiveTab('presets')}
                  className={cn(
                    "flex-1 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer",
                    activeTab === 'presets' 
                      ? "bg-brand-purple text-white shadow-md" 
                      : "text-gray-400 hover:text-white hover:bg-white/5"
                  )}
                >
                  Desk Themes
                </button>
                <button
                  onClick={() => setActiveTab('custom')}
                  className={cn(
                    "flex-1 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer",
                    activeTab === 'custom' 
                      ? "bg-brand-purple text-white shadow-md" 
                      : "text-gray-400 hover:text-white hover:bg-white/5"
                  )}
                >
                  Custom Images
                </button>
              </div>

              {/* Tab 1: Built-in Desks Presets */}
              {activeTab === 'presets' && (
                <div className="grid grid-cols-2 gap-3 mt-5">
                  {PRESET_BGS.map((bg) => {
                    const isSelected = selectedBg.id === bg.id;
                    return (
                      <button
                        key={bg.id}
                        onClick={() => {
                          saveBg(bg);
                          setShowBgPopup(false);
                        }}
                        className={cn(
                          "h-24 rounded-2xl relative overflow-hidden border transition-all hover:scale-102 flex flex-col items-center justify-center gap-1.5 cursor-pointer group",
                          isSelected ? "border-brand-purple" : "border-white/10 hover:border-white/20",
                          bg.bgClass
                        )}
                      >
                        {isSelected && (
                          <div className="absolute inset-0 bg-brand-purple/5 border border-brand-purple/20 flex items-center justify-center z-20">
                            <span className="p-1 rounded-full bg-brand-purple text-white">
                              <Check className="w-3.5 h-3.5" />
                            </span>
                          </div>
                        )}
                        <span className={cn(
                          "text-[10px] font-mono tracking-wider text-center select-none z-10 transition-colors uppercase font-bold",
                          isSelected ? "text-brand-purple" : "text-gray-300 group-hover:text-white"
                        )}>
                          {bg.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Tab 2: Custom Backdrops */}
              {activeTab === 'custom' && (
                <div className="mt-5 space-y-4">
                  {/* File Upload Option */}
                  <div className="p-4 rounded-2xl border border-white/5 bg-white/5 flex flex-col items-center justify-center text-center">
                    <Upload className="w-8 h-8 text-brand-purple/60 mb-2" />
                    <span className="text-xs text-gray-300">Upload Image File</span>
                    <span className="text-[10px] text-gray-500 mt-1 select-none">Supports PNG, JPG, JPEG</span>
                    
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleBgFileUpload}
                      accept="image/*"
                      className="hidden"
                    />
                    
                    <GlowButton
                      variant="secondary"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                      className="mt-3.5 py-1.5"
                    >
                      Browse Device
                    </GlowButton>
                  </div>

                  <div className="flex items-center gap-3 text-xs text-gray-500 font-mono my-2 justify-center">
                    <span className="h-px w-8 bg-white/5" />
                    <span>OR</span>
                    <span className="h-px w-8 bg-white/5" />
                  </div>

                  {/* Direct Link URL option */}
                  <form onSubmit={handleBgUrlSubmit} className="space-y-3">
                    <div className="flex flex-col space-y-1">
                      <label className="text-[10px] font-mono uppercase text-gray-400">Direct Image URL</label>
                      <div className="flex items-center gap-2 mt-1">
                        <div className="relative flex-1">
                          <Link2 className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                          <input
                            type="url"
                            value={customBgUrl}
                            onChange={(e) => setCustomBgUrl(e.target.value)}
                            placeholder="https://images.unsplash.com/photo-..."
                            className="w-full bg-white/5 border border-white/10 rounded-xl py-2 pl-10 pr-4 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-brand-purple transition-colors animate-none"
                          />
                        </div>
                        <GlowButton
                          type="submit"
                          variant="primary"
                          size="sm"
                          className="py-2.5 px-3 text-xs"
                        >
                          Apply Link
                        </GlowButton>
                      </div>
                    </div>
                  </form>
                </div>
              )}

              <div className="mt-6 flex justify-end">
                <GlowButton
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowBgPopup(false)}
                >
                  Cancel
                </GlowButton>
              </div>

            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
