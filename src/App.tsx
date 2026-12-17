import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Plus,
  Trash2,
  Clock,
  Music,
  BellRing,
  Folder,
  FolderOpen,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Shuffle,
  Repeat,
  Repeat1,
  Menu,
  PanelLeftClose
} from 'lucide-react';
import { getDirectories, saveDirectory, deleteDirectory, saveDirectories } from './lib/db';
import { Modal } from './components/Modal';

type AudioNode = {
  name: string;
  path: string;
  handle: any;
  files: any[];
  children: AudioNode[];
};

type RootData = {
  rootName: string;
  handle: any;
  tree: AudioNode;
};

const scanDirectory = async (dirHandle: any, currentPath: string = ''): Promise<AudioNode> => {
  const path = currentPath ? `${currentPath}/${dirHandle.name}` : dirHandle.name;
  const node: AudioNode = {
    name: dirHandle.name,
    path,
    handle: dirHandle,
    files: [],
    children: []
  };

  for await (const entry of dirHandle.values()) {
    if (entry.kind === 'file' && entry.name.match(/\.(mp3|wav|ogg|m4a|flac|aac)$/i)) {
      node.files.push({
        handle: entry,
        name: entry.name,
        path: path
      });
    } else if (entry.kind === 'directory') {
      try {
        const childNode = await scanDirectory(entry, path);
        if (childNode.files.length > 0 || childNode.children.length > 0) {
          node.children.push(childNode);
        }
      } catch (e) {
        console.warn('Could not read directory', entry.name, e);
      }
    }
  }
  
  node.files.sort((a: any, b: any) => a.name.localeCompare(b.name));
  node.children.sort((a: any, b: any) => a.name.localeCompare(b.name));
  return node;
};

const verifyPermission = async (dirHandle: any) => {
  const options = { mode: 'read' as const };
  if ((await dirHandle.queryPermission(options)) === 'granted') {
    return true;
  }
  if ((await dirHandle.requestPermission(options)) === 'granted') {
    return true;
  }
  return false;
};

const FolderTreeItem = ({ node, rootData, selectedItems, onSelect, level = 0 }: any) => {
  const isSelected = selectedItems.some((item: any) => item.path === node.path && item.rootName === rootData.rootName);
  
  const storageKey = `folder-toggle-${rootData.rootName}-${node.path}`;
  const [isOpen, setIsOpen] = useState(() => {
    const saved = localStorage.getItem(storageKey);
    return saved !== null ? JSON.parse(saved) : true;
  });

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (node.children.length > 0) {
      const nextState = !isOpen;
      setIsOpen(nextState);
      localStorage.setItem(storageKey, JSON.stringify(nextState));
    }
  };

  const gatherFilesCount = (n: AudioNode): number => {
    let count = n.files.length;
    for (const child of n.children) {
      count += gatherFilesCount(child);
    }
    return count;
  };

  const totalFiles = gatherFilesCount(node);

  return (
    <div className="flex flex-col">
      <div 
        className={`flex items-center gap-2 p-2 rounded-lg cursor-pointer transition-colors ${isSelected ? 'bg-indigo-500/20 text-indigo-300' : 'hover:bg-zinc-800/50 text-zinc-400 hover:text-zinc-200'}`}
        style={{ paddingLeft: `${level * 16 + 8}px` }}
        onClick={() => {
          if (totalFiles > 0) onSelect(node, rootData, false);
        }}
      >
        <div 
          className="w-5 h-5 flex items-center justify-center hover:bg-zinc-700/50 rounded cursor-pointer"
          onClick={handleToggle}
        >
          {node.children.length > 0 && (isOpen ? <ChevronDown className="w-4 h-4"/> : <ChevronRight className="w-4 h-4"/>)}
        </div>
        
        <input 
          type="checkbox" 
          checked={isSelected}
          onChange={() => {}}
          onClick={(e) => {
            e.stopPropagation();
            if (totalFiles > 0) onSelect(node, rootData, true);
          }}
          className="w-4 h-4 rounded border-zinc-600 text-indigo-500 focus:ring-indigo-500 focus:ring-offset-zinc-900 bg-zinc-800 cursor-pointer"
        />

        <span className="truncate text-sm flex-1">{node.name}</span>
        {totalFiles > 0 && <span className="text-[10px] text-zinc-500">{totalFiles}</span>}
      </div>
      {isOpen && node.children.length > 0 && (
        <div className="flex flex-col relative">
          <div className="absolute left-0 top-0 bottom-0 w-px bg-zinc-800/80" style={{ marginLeft: `${level * 16 + 18}px` }} />
          {node.children.map((child: any) => (
            <FolderTreeItem key={child.path} node={child} rootData={rootData} selectedItems={selectedItems} onSelect={onSelect} level={level + 1} />
          ))}
        </div>
      )}
    </div>
  );
};

const TimeInput = ({ 
  value, 
  onChange, 
  onComplete, 
  options, 
  placeholder 
}: { 
  value: string, 
  onChange: (v: string) => void, 
  onComplete: (v: string) => void, 
  options: string[], 
  placeholder: string 
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        if (isOpen) {
          setIsOpen(false);
          onComplete(value);
        }
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, value, onComplete]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/\D/g, '').slice(0, 2);
    onChange(val);
    setIsOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === 'Escape') {
      setIsOpen(false);
      onComplete(value);
      (e.target as HTMLElement).blur();
    }
  };

  const handleOptionClick = (opt: string) => {
    onChange(opt);
    setIsOpen(false);
    onComplete(opt);
  };

  return (
    <div className="relative flex-1" ref={wrapperRef}>
      <input
        type="text"
        value={value}
        onChange={handleChange}
        onFocus={() => setIsOpen(true)}
        onClick={() => setIsOpen(true)}
        onKeyDown={handleKeyDown}
        className="w-full bg-zinc-950 border border-zinc-800 text-zinc-100 text-lg font-mono p-2 rounded-xl focus:outline-none focus:border-indigo-500/50 text-center transition-all"
        placeholder={placeholder}
      />
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 5 }}
            transition={{ duration: 0.15 }}
            className="absolute bottom-full left-0 right-0 mb-2 max-h-48 overflow-y-auto custom-scrollbar bg-zinc-900 border border-zinc-700 rounded-xl z-50 shadow-2xl"
          >
            {options.map(opt => (
              <div
                key={opt}
                onClick={() => handleOptionClick(opt)}
                className="p-2 text-center font-mono text-zinc-300 hover:bg-indigo-500/20 hover:text-indigo-300 cursor-pointer transition-colors"
              >
                {opt}
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const SpeedInput = ({ 
  value, 
  onChange, 
  onComplete, 
  options 
}: { 
  value: string, 
  onChange: (v: string) => void, 
  onComplete: (v: string) => void, 
  options: string[] 
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        if (isOpen) {
          setIsOpen(false);
          onComplete(value);
        }
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, value, onComplete]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // Allow digits and a single decimal point
    const val = e.target.value.replace(/[^0-9.]/g, '');
    // Prevent multiple decimal points
    const parts = val.split('.');
    const cleanVal = parts.length > 2 ? parts[0] + '.' + parts.slice(1).join('') : val;
    onChange(cleanVal);
    setIsOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === 'Escape') {
      setIsOpen(false);
      onComplete(value);
      (e.target as HTMLElement).blur();
    }
  };

  const handleOptionClick = (opt: string) => {
    onChange(opt);
    setIsOpen(false);
    onComplete(opt);
  };

  return (
    <div className="relative w-16" ref={wrapperRef}>
      <div className="relative flex items-center">
        <span className="absolute left-1 text-[10px] text-zinc-500 pointer-events-none">&times;</span>
        <input
          type="text"
          value={value}
          onChange={handleChange}
          onFocus={() => setIsOpen(true)}
          onClick={() => setIsOpen(true)}
          onKeyDown={handleKeyDown}
          className="w-full bg-transparent text-zinc-400 hover:text-zinc-200 focus:text-zinc-100 text-xs font-mono p-1 pl-4 rounded focus:outline-none focus:bg-zinc-800 text-left transition-all cursor-pointer"
          placeholder="1.00"
        />
      </div>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 5 }}
            transition={{ duration: 0.15 }}
            className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-16 max-h-48 overflow-y-auto custom-scrollbar bg-zinc-900 border border-zinc-700 rounded-lg z-50 shadow-2xl"
          >
            {options.map(opt => (
              <div
                key={opt}
                onClick={() => handleOptionClick(opt)}
                className="p-1.5 text-center font-mono text-xs text-zinc-300 hover:bg-indigo-500/20 hover:text-indigo-300 cursor-pointer transition-colors"
              >
                &times; {opt}
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default function App() {
  const [directories, setDirectories] = useState<RootData[]>([]);
  const [selectedItems, setSelectedItems] = useState<{path: string, rootName: string}[]>([]);
  const [currentFiles, setCurrentFiles] = useState<any[]>([]);
  const [currentUrl, setCurrentUrl] = useState<string | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
    const saved = localStorage.getItem('sidebar-open');
    return saved !== null ? JSON.parse(saved) : true;
  });

  useEffect(() => {
    localStorage.setItem('sidebar-open', JSON.stringify(isSidebarOpen));
  }, [isSidebarOpen]);

  const [playQueue, setPlayQueue] = useState<number[]>([]);
  const [queueIndex, setQueueIndex] = useState<number>(-1);
  const currentFileIndex = playQueue[queueIndex] ?? -1;

  const [isShuffle, setIsShuffle] = useState(true);
  const [repeatMode, setRepeatMode] = useState(1); // 0: off, 1: all, 2: one
  const [playbackSpeed, setPlaybackSpeed] = useState('1.00');

  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [savedDuration, setSavedDuration] = useState(0);

  const [alarmTime, setAlarmTime] = useState<string>('');
  const [alarmHour, setAlarmHour] = useState('00');
  const [alarmMinute, setAlarmMinute] = useState('00');
  const [isAlarmActive, setIsAlarmActive] = useState(false);
  const [showErrorModal, setShowErrorModal] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (audioRef.current) {
      const rate = parseFloat(playbackSpeed);
      if (!isNaN(rate) && rate > 0 && rate <= 16) {
        audioRef.current.playbackRate = rate;
      }
    }
  }, [playbackSpeed, currentUrl]);

  const parentRef = useRef<HTMLDivElement>(null);
  const rowVirtualizer = useVirtualizer({
    count: currentFiles.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 64,
    overscan: 5,
  });

  const alarmIntervalRef = useRef<number | null>(null);
  const pendingRestoreTime = useRef<number>(0);

  // Load directories, alarm, and playback state on mount
  useEffect(() => {
    loadDirectories();
    const savedAlarm = localStorage.getItem('alarmTime');
    const savedAlarmActive = localStorage.getItem('isAlarmActive');
    if (savedAlarm) {
      setAlarmTime(savedAlarm);
      const [h, m] = savedAlarm.split(':');
      setAlarmHour(h);
      setAlarmMinute(m);
    }
    if (savedAlarmActive === 'true') setIsAlarmActive(true);
  }, []);

  // Cleanup object URLs
  useEffect(() => {
    return () => {
      if (currentUrl) URL.revokeObjectURL(currentUrl);
    };
  }, [currentUrl]);

  // Save playback state periodically
  useEffect(() => {
    if (!isPlaying && selectedItems.length > 0 && currentFiles[currentFileIndex]) {
      const state = {
        selectedItems,
        fileName: currentFiles[currentFileIndex].name,
        time: audioRef.current?.currentTime || 0,
        duration: audioRef.current?.duration || 0,
        isShuffle,
        repeatMode,
        playbackSpeed,
        playQueue,
        queueIndex
      };
      localStorage.setItem('playbackState', JSON.stringify(state));

      const currentKey = JSON.stringify(selectedItems.map(i => i.rootName + ':' + i.path).sort());
      const folderStatesStr = localStorage.getItem('folderStates') || '{}';
      const folderStates = JSON.parse(folderStatesStr);
      folderStates[currentKey] = {
        fileName: currentFiles[currentFileIndex].name,
        time: audioRef.current?.currentTime || 0,
        duration: audioRef.current?.duration || 0,
        isShuffle,
        playQueue,
        queueIndex
      };
      localStorage.setItem('folderStates', JSON.stringify(folderStates));
    }
  }, [isPlaying, selectedItems, currentFiles, currentFileIndex, isShuffle, repeatMode, playbackSpeed, playQueue, queueIndex]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (isPlaying && selectedItems.length > 0 && currentFiles[currentFileIndex]) {
        const state = {
          selectedItems,
          fileName: currentFiles[currentFileIndex].name,
          time: audioRef.current?.currentTime || 0,
          duration: audioRef.current?.duration || 0,
          isShuffle,
          repeatMode,
          playbackSpeed,
          playQueue,
          queueIndex
        };
        localStorage.setItem('playbackState', JSON.stringify(state));

        // Also update folderStates continuously
        const currentKey = JSON.stringify(selectedItems.map(i => i.rootName + ':' + i.path).sort());
        const folderStatesStr = localStorage.getItem('folderStates') || '{}';
        const folderStates = JSON.parse(folderStatesStr);
        folderStates[currentKey] = {
          fileName: currentFiles[currentFileIndex].name,
          time: audioRef.current?.currentTime || 0,
          duration: audioRef.current?.duration || 0,
          isShuffle,
          playQueue,
          queueIndex
        };
        localStorage.setItem('folderStates', JSON.stringify(folderStates));
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [isPlaying, selectedItems, currentFiles, currentFileIndex, isShuffle, repeatMode, playbackSpeed, playQueue, queueIndex]);

  const loadDirectories = async () => {
    try {
      const loadedDirs = await getDirectories();
      setDirectories(loadedDirs);
      
      // Restore state
      const savedStateStr = localStorage.getItem('playbackState');
      if (savedStateStr) {
        const state = JSON.parse(savedStateStr);
        setIsShuffle(state.isShuffle ?? true);
        setRepeatMode(state.repeatMode ?? 1);
        setPlaybackSpeed(state.playbackSpeed ?? '1.00');
        
        if (state.selectedItems && state.selectedItems.length > 0) {
          setSelectedItems(state.selectedItems);
          
          let allFiles: any[] = [];
          state.selectedItems.forEach((item: any) => {
            const root = loadedDirs.find((d: RootData) => d.rootName === item.rootName);
            if (root) {
              const findNode = (n: AudioNode, p: string): AudioNode | null => {
                if (n.path === p) return n;
                for (const child of n.children) {
                  const found = findNode(child, p);
                  if (found) return found;
                }
                return null;
              };
              const foundNode = findNode(root.tree, item.path);
              if (foundNode) {
                const gatherFiles = (n: AudioNode): any[] => {
                  let files = n.files.map(f => ({ ...f, rootHandle: root.handle }));
                  for (const child of n.children) {
                    files = files.concat(gatherFiles(child));
                  }
                  return files;
                };
                allFiles = allFiles.concat(gatherFiles(foundNode));
              }
            }
          });

          const uniqueFilesMap = new Map();
          allFiles.forEach(f => {
            uniqueFilesMap.set(f.path + '/' + f.name, f);
          });
          allFiles = Array.from(uniqueFilesMap.values());

          setCurrentFiles(allFiles);
          
          const fileIdx = allFiles.findIndex(f => f.name === state.fileName);
          if (fileIdx !== -1) {
            let restoredQueue = state.playQueue;
            let restoredQueueIndex = state.queueIndex;
            
            if (!restoredQueue || restoredQueue.length !== allFiles.length || restoredQueue[restoredQueueIndex] !== fileIdx) {
              restoredQueue = Array.from({length: allFiles.length}, (_, i) => i);
              if (state.isShuffle) {
                for (let i = restoredQueue.length - 1; i > 0; i--) {
                  const j = Math.floor(Math.random() * (i + 1));
                  [restoredQueue[i], restoredQueue[j]] = [restoredQueue[j], restoredQueue[i]];
                }
                restoredQueueIndex = restoredQueue.indexOf(fileIdx);
              } else {
                restoredQueueIndex = fileIdx;
              }
            }
            
            setPlayQueue(restoredQueue);
            setQueueIndex(restoredQueueIndex);
            
            setProgress(state.time);
            setSavedDuration(state.duration || 0);
            pendingRestoreTime.current = state.time;
          }
        }
      }
    } catch (error) {
      showError('Failed to load folders from local storage.');
    }
  };

  const showError = (msg: string) => {
    setErrorMessage(msg);
    setShowErrorModal(true);
  };

  const handleAddFolder = async () => {
    if (!('showDirectoryPicker' in window)) {
      showError("Your browser does not support folder selection. Please use Chrome, Edge, or Opera.");
      return;
    }
    try {
      // @ts-ignore
      const dirHandle = await window.showDirectoryPicker();
      const tree = await scanDirectory(dirHandle);
      const rootData: RootData = { rootName: dirHandle.name, handle: dirHandle, tree };
      await saveDirectory(rootData);
      
      setDirectories(prev => {
        const filtered = prev.filter(d => d.rootName !== dirHandle.name);
        return [...filtered, rootData];
      });
    } catch (e) {
      // User cancelled or error
    }
  };

  const updateSelectionAndFiles = (newSelectedItems: {path: string, rootName: string}[], dirs: RootData[] = directories) => {
    // Save current state before switching
    if (selectedItems.length > 0 && currentFiles.length > 0 && currentFileIndex >= 0) {
      const currentKey = JSON.stringify(selectedItems.map(i => i.rootName + ':' + i.path).sort());
      const folderStatesStr = localStorage.getItem('folderStates') || '{}';
      const folderStates = JSON.parse(folderStatesStr);
      folderStates[currentKey] = {
        fileName: currentFiles[currentFileIndex]?.name,
        time: audioRef.current?.currentTime || 0,
        duration: audioRef.current?.duration || 0,
        isShuffle,
        playQueue,
        queueIndex
      };
      localStorage.setItem('folderStates', JSON.stringify(folderStates));
    }

    setSelectedItems(newSelectedItems);

    if (newSelectedItems.length === 0) {
      setCurrentFiles([]);
      setPlayQueue([]);
      setQueueIndex(-1);
      handleStop();
      return;
    }

    let allFiles: any[] = [];
    newSelectedItems.forEach(item => {
      const root = dirs.find(d => d.rootName === item.rootName);
      if (root) {
        const findNode = (n: AudioNode, p: string): AudioNode | null => {
          if (n.path === p) return n;
          for (const child of n.children) {
            const found = findNode(child, p);
            if (found) return found;
          }
          return null;
        };
        const foundNode = findNode(root.tree, item.path);
        if (foundNode) {
          const gatherFiles = (n: AudioNode): any[] => {
            let files = n.files.map(f => ({ ...f, rootHandle: root.handle }));
            for (const child of n.children) {
              files = files.concat(gatherFiles(child));
            }
            return files;
          };
          allFiles = allFiles.concat(gatherFiles(foundNode));
        }
      }
    });

    const uniqueFilesMap = new Map();
    allFiles.forEach(f => {
      uniqueFilesMap.set(f.path + '/' + f.name, f);
    });
    allFiles = Array.from(uniqueFilesMap.values());

    setCurrentFiles(allFiles);

    // Restore state for new selection
    const newKey = JSON.stringify(newSelectedItems.map(i => i.rootName + ':' + i.path).sort());
    const folderStatesStr = localStorage.getItem('folderStates') || '{}';
    const folderStates = JSON.parse(folderStatesStr);
    const savedState = folderStates[newKey];

    if (savedState && allFiles.length > 0) {
      const fileIdx = allFiles.findIndex(f => f.name === savedState.fileName);
      if (fileIdx !== -1) {
        let restoredQueue = savedState.playQueue;
        let restoredQueueIndex = savedState.queueIndex;
        
        if (!restoredQueue || restoredQueue.length !== allFiles.length || restoredQueue[restoredQueueIndex] !== fileIdx) {
          restoredQueue = Array.from({length: allFiles.length}, (_, i) => i);
          if (savedState.isShuffle ?? isShuffle) {
            for (let i = restoredQueue.length - 1; i > 0; i--) {
              const j = Math.floor(Math.random() * (i + 1));
              [restoredQueue[i], restoredQueue[j]] = [restoredQueue[j], restoredQueue[i]];
            }
            restoredQueueIndex = restoredQueue.indexOf(fileIdx);
          } else {
            restoredQueueIndex = fileIdx;
          }
        }
        
        setPlayQueue(restoredQueue);
        setQueueIndex(restoredQueueIndex);
        if (savedState.isShuffle !== undefined) {
          setIsShuffle(savedState.isShuffle);
        }
        setProgress(savedState.time || 0);
        setSavedDuration(savedState.duration || 0);
        pendingRestoreTime.current = savedState.time || 0;
        
        setIsPlaying(false);
        setDuration(0);
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current.src = '';
        }
        return;
      }
    }

    // Default behavior if no saved state
    const newQueue = Array.from({length: allFiles.length}, (_, i) => i);
    if (isShuffle) {
      for (let i = newQueue.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [newQueue[i], newQueue[j]] = [newQueue[j], newQueue[i]];
      }
    }
    setPlayQueue(newQueue);
    setQueueIndex(-1);
    handleStop();
  };

  const handleRemoveFolder = async (name: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await deleteDirectory(name);
      const newDirs = directories.filter(d => d.rootName !== name);
      setDirectories(newDirs);
      
      const newSelectedItems = selectedItems.filter(item => item.rootName !== name);
      if (newSelectedItems.length !== selectedItems.length) {
        updateSelectionAndFiles(newSelectedItems, newDirs);
      }
    } catch (error) {
      showError('Failed to delete folder.');
    }
  };

  const moveFolderUp = async (index: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (index === 0) return;
    const newDirs = [...directories];
    [newDirs[index - 1], newDirs[index]] = [newDirs[index], newDirs[index - 1]];
    setDirectories(newDirs);
    try {
      await saveDirectories(newDirs);
    } catch (error) {
      showError('Failed to save folder order.');
    }
  };

  const moveFolderDown = async (index: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (index === directories.length - 1) return;
    const newDirs = [...directories];
    [newDirs[index + 1], newDirs[index]] = [newDirs[index], newDirs[index + 1]];
    setDirectories(newDirs);
    try {
      await saveDirectories(newDirs);
    } catch (error) {
      showError('Failed to save folder order.');
    }
  };

  const handleSelectNode = (node: AudioNode, rootData: RootData, isMulti: boolean) => {
    let newSelectedItems = [...selectedItems];
    const itemIndex = newSelectedItems.findIndex(item => item.path === node.path && item.rootName === rootData.rootName);

    const getAllPaths = (n: AudioNode): string[] => {
      let paths = [n.path];
      n.children.forEach(child => {
        paths = paths.concat(getAllPaths(child));
      });
      return paths;
    };

    const nodePaths = getAllPaths(node);

    if (isMulti) {
      if (itemIndex >= 0) {
        // Uncheck: remove the node and all its descendants
        newSelectedItems = newSelectedItems.filter(item => 
          !(item.rootName === rootData.rootName && nodePaths.includes(item.path))
        );
        // Also remove all ancestors of the unchecked node
        newSelectedItems = newSelectedItems.filter(item => {
          if (item.rootName !== rootData.rootName) return true;
          if (node.path.startsWith(item.path + '/')) return false;
          return true;
        });
      } else {
        // Check: add the node and all its descendants
        nodePaths.forEach(p => {
          if (!newSelectedItems.some(item => item.path === p && item.rootName === rootData.rootName)) {
            newSelectedItems.push({ path: p, rootName: rootData.rootName });
          }
        });

        // Check ancestors to see if they should be checked
        const checkAncestors = (currentPath: string) => {
          const findParent = (n: AudioNode, targetPath: string): AudioNode | null => {
            for (const child of n.children) {
              if (child.path === targetPath) return n;
              const found = findParent(child, targetPath);
              if (found) return found;
            }
            return null;
          };
          
          const parent = findParent(rootData.tree, currentPath);
          if (parent) {
            const allChildrenChecked = parent.children.every(child => 
              newSelectedItems.some(item => item.path === child.path && item.rootName === rootData.rootName)
            );
            if (allChildrenChecked) {
              if (!newSelectedItems.some(item => item.path === parent.path && item.rootName === rootData.rootName)) {
                newSelectedItems.push({ path: parent.path, rootName: rootData.rootName });
                checkAncestors(parent.path); // Recurse upwards
              }
            }
          }
        };
        checkAncestors(node.path);
      }
    } else {
      newSelectedItems = nodePaths.map(p => ({ path: p, rootName: rootData.rootName }));
    }

    updateSelectionAndFiles(newSelectedItems);
  };

  const playFile = async (index: number) => {
    if (index < 0 || index >= currentFiles.length) return;
    
    const fileEntry = currentFiles[index];
    const rootHandle = fileEntry.rootHandle;
    if (!rootHandle) return;
    
    const hasPerm = await verifyPermission(rootHandle);
    if (!hasPerm) {
      showError("Permission to access folder was denied.");
      return;
    }

    try {
      const fileHandle = fileEntry.handle || fileEntry;
      const file = await fileHandle.getFile();
      const url = URL.createObjectURL(file);
      
      if (currentUrl) URL.revokeObjectURL(currentUrl);
      setCurrentUrl(url);
      
      if (audioRef.current) {
        audioRef.current.src = url;
        
        if (pendingRestoreTime.current > 0) {
          audioRef.current.currentTime = pendingRestoreTime.current;
          setProgress(pendingRestoreTime.current);
          pendingRestoreTime.current = 0;
        }
        
        audioRef.current.play().then(() => {
          setIsPlaying(true);
          const qIdx = playQueue.indexOf(index);
          setQueueIndex(qIdx !== -1 ? qIdx : 0);
        }).catch(() => {
          setIsPlaying(false);
          showError('Autoplay blocked. Please click play manually.');
        });
      }
    } catch (e) {
      showError("Failed to play file. Permission might have been revoked.");
    }
  };

  const togglePlayPause = async () => {
    if (currentFiles.length === 0) return;
    
    if (queueIndex === -1) {
      await playFile(playQueue[0]);
      return;
    }
    
    if (isPlaying) {
      audioRef.current?.pause();
      setIsPlaying(false);
    } else {
      const currentFile = currentFiles[playQueue[queueIndex]];
      if (currentFile && currentFile.rootHandle) {
        const hasPerm = await verifyPermission(currentFile.rootHandle);
        if (!hasPerm) {
          showError("Permission to access folder was denied.");
          return;
        }
      }
      
      if (!audioRef.current?.src || audioRef.current.src.endsWith(window.location.host + '/')) {
        await playFile(playQueue[queueIndex]);
      } else {
        audioRef.current?.play().then(() => {
          setIsPlaying(true);
        }).catch(() => {
          showError('Failed to play audio. Please interact with the document first.');
        });
      }
    }
  };

  const handleStop = () => {
    setIsPlaying(false);
    setQueueIndex(-1);
    setProgress(0);
    setDuration(0);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current.src = '';
    }
  };

  const playNext = () => {
    if (currentFiles.length === 0 || queueIndex === -1) return;
    
    if (repeatMode === 2) {
      playFile(playQueue[queueIndex]);
      return;
    }
    
    if (queueIndex + 1 < playQueue.length) {
      playFile(playQueue[queueIndex + 1]);
    } else {
      if (repeatMode === 1) {
        playFile(playQueue[0]);
      } else {
        handleStop();
      }
    }
  };

  const playPrev = () => {
    if (currentFiles.length === 0 || queueIndex === -1) return;
    
    if (audioRef.current && audioRef.current.currentTime > 3) {
      audioRef.current.currentTime = 0;
      return;
    }
    
    if (queueIndex - 1 >= 0) {
      playFile(playQueue[queueIndex - 1]);
    } else {
      if (repeatMode === 1) {
        playFile(playQueue[playQueue.length - 1]);
      } else {
        if (audioRef.current) audioRef.current.currentTime = 0;
      }
    }
  };

  const toggleShuffle = () => {
    const newShuffle = !isShuffle;
    setIsShuffle(newShuffle);
    if (currentFiles.length > 0) {
      const currentFileIdx = playQueue[queueIndex];
      const newQueue = Array.from({length: currentFiles.length}, (_, i) => i);
      if (newShuffle) {
        for (let i = newQueue.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [newQueue[i], newQueue[j]] = [newQueue[j], newQueue[i]];
        }
      }
      setPlayQueue(newQueue);
      if (currentFileIdx !== undefined && currentFileIdx !== -1) {
        setQueueIndex(newQueue.indexOf(currentFileIdx));
      } else {
        setQueueIndex(-1);
      }
    }
  };

  const toggleRepeat = () => {
    setRepeatMode((prev) => (prev + 1) % 3);
  };

  // Keyboard Shortcuts
  const actionsRef = useRef({ togglePlayPause, playNext, playPrev });
  useEffect(() => {
    actionsRef.current = { togglePlayPause, playNext, playPrev };
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      
      if (e.ctrlKey && e.key === '\\') {
        e.preventDefault();
        setIsSidebarOpen(prev => !prev);
      } else if (e.code === 'Space') {
        e.preventDefault();
        actionsRef.current.togglePlayPause();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        actionsRef.current.playNext();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        actionsRef.current.playPrev();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Alarm Logic
  useEffect(() => {
    if (alarmIntervalRef.current) clearInterval(alarmIntervalRef.current);

    if (isAlarmActive && alarmTime) {
      const [hours, minutes] = alarmTime.split(':').map(Number);
      
      const now = new Date();
      let targetDate = new Date();
      targetDate.setHours(hours, minutes, 0, 0);

      // If the target time is in the past or exactly now, set it for tomorrow
      if (targetDate <= now) {
        targetDate.setDate(targetDate.getDate() + 1);
      }

      const targetTimeMs = targetDate.getTime();

      alarmIntervalRef.current = window.setInterval(() => {
        if (Date.now() >= targetTimeMs) {
          triggerAlarm();
        }
      }, 1000);
    }

    return () => {
      if (alarmIntervalRef.current) clearInterval(alarmIntervalRef.current);
    };
  }, [isAlarmActive, alarmTime, currentFiles, isPlaying]);

  const triggerAlarm = () => {
    setIsAlarmActive(false);
    localStorage.setItem('isAlarmActive', 'false');
    if (!isPlaying) {
      togglePlayPause();
    }
  };

  const toggleAlarm = () => {
    let parsedH = parseInt(alarmHour);
    if (isNaN(parsedH)) parsedH = 0;
    if (parsedH > 23) parsedH = 23;
    
    let parsedM = parseInt(alarmMinute);
    if (isNaN(parsedM)) parsedM = 0;
    if (parsedM > 59) parsedM = 59;
    
    const formattedH = parsedH.toString().padStart(2, '0');
    const formattedM = parsedM.toString().padStart(2, '0');
    const newTime = `${formattedH}:${formattedM}`;
    
    setAlarmHour(formattedH);
    setAlarmMinute(formattedM);
    setAlarmTime(newTime);

    const newActiveState = !isAlarmActive;
    setIsAlarmActive(newActiveState);
    localStorage.setItem('isAlarmActive', String(newActiveState));
    localStorage.setItem('alarmTime', newTime);
  };

  const handleAlarmChange = (h: string, m: string) => {
    let parsedH = parseInt(h);
    if (isNaN(parsedH)) parsedH = 0;
    if (parsedH > 23) parsedH = 23;
    
    let parsedM = parseInt(m);
    if (isNaN(parsedM)) parsedM = 0;
    if (parsedM > 59) parsedM = 59;
    
    const formattedH = parsedH.toString().padStart(2, '0');
    const formattedM = parsedM.toString().padStart(2, '0');
    
    setAlarmHour(formattedH);
    setAlarmMinute(formattedM);
    
    const newTime = `${formattedH}:${formattedM}`;
    setAlarmTime(newTime);
    if (isAlarmActive) {
      localStorage.setItem('alarmTime', newTime);
    }
  };

  const formatTime = (seconds: number) => {
    if (isNaN(seconds)) return '0:00';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = Number(e.target.value);
    setProgress(time);
    if (audioRef.current && audioRef.current.src && !audioRef.current.src.endsWith(window.location.host + '/')) {
      audioRef.current.currentTime = time;
    } else {
      pendingRestoreTime.current = time;
    }
  };

  // Calculate next alarm time string
  const getNextAlarmString = () => {
    if (!alarmTime || !isAlarmActive) return '';
    const [hours, minutes] = alarmTime.split(':').map(Number);
    const now = new Date();
    const alarmDate = new Date();
    alarmDate.setHours(hours, minutes, 0, 0);

    if (alarmDate <= now) {
      alarmDate.setDate(alarmDate.getDate() + 1);
    }

    const diffMs = alarmDate.getTime() - now.getTime();
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffMinutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
    
    if (diffHours === 0 && diffMinutes === 0) return 'in less than a minute';
    return `in ${diffHours}h ${diffMinutes}m`;
  };

  const displayDuration = duration || savedDuration || 0;

  return (
    <div className="flex h-screen bg-zinc-950 text-zinc-100 font-sans overflow-hidden selection:bg-indigo-500/30">
      <audio
        ref={audioRef}
        onTimeUpdate={() => setProgress(audioRef.current?.currentTime || 0)}
        onLoadedMetadata={() => setDuration(audioRef.current?.duration || 0)}
        onEnded={playNext}
      />

      {/* Sidebar */}
      <AnimatePresence initial={false}>
        {isSidebarOpen && (
          <motion.aside 
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 256, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="bg-zinc-900/40 border-r border-zinc-800/50 flex flex-col flex-shrink-0 overflow-hidden"
          >
            <div className="w-64 flex flex-col h-full">
              <div className="p-4 border-b border-zinc-800/50 flex items-center justify-between">
                <h1 className="font-semibold flex items-center gap-2">
                  <Music className="w-5 h-5 text-indigo-400" />
                  Library
                </h1>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setIsSidebarOpen(false)}
                    className="p-1.5 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 rounded-lg transition-all hover:scale-110 active:scale-90 cursor-pointer"
                    title="Close Sidebar (Ctrl + \)"
                  >
                    <PanelLeftClose className="w-4 h-4" />
                  </button>
                  <button
                    onClick={handleAddFolder}
                    className="p-1.5 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 rounded-lg transition-all hover:scale-110 active:scale-90 cursor-pointer"
                    title="Add Folder"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-4">
                {directories.length === 0 ? (
                  <div className="p-4 text-xs text-zinc-500 text-center">
                    No folders added yet. Click + to add one.
                  </div>
                ) : (
                  directories.map((dir, index) => (
                    <motion.div 
                      layout
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ type: "spring", stiffness: 300, damping: 30 }}
                      key={dir.rootName} 
                      className="flex flex-col"
                    >
                      <div className="flex items-center justify-between group px-2 mb-1">
                        <div className="flex items-center gap-1 overflow-hidden">
                          <div className="flex items-center gap-0.5">
                            <button
                              onClick={(e) => moveFolderUp(index, e)}
                              disabled={index === 0}
                              className={`p-0.5 rounded transition-all active:scale-95 cursor-pointer ${index === 0 ? 'text-zinc-700 cursor-not-allowed' : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800'}`}
                              title="Move Up"
                            >
                              <ChevronUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={(e) => moveFolderDown(index, e)}
                              disabled={index === directories.length - 1}
                              className={`p-0.5 rounded transition-all active:scale-95 cursor-pointer ${index === directories.length - 1 ? 'text-zinc-700 cursor-not-allowed' : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800'}`}
                              title="Move Down"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <span className="text-xs font-semibold text-zinc-500 uppercase tracking-wider truncate pr-2">{dir.rootName}</span>
                        </div>
                        <button
                          onClick={(e) => handleRemoveFolder(dir.rootName, e)}
                          className="p-1 text-zinc-400 hover:text-red-400 rounded transition-all active:scale-95 focus:opacity-100 cursor-pointer"
                          title="Remove Folder"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <FolderTreeItem 
                        node={dir.tree} 
                        rootData={dir} 
                        selectedItems={selectedItems} 
                        onSelect={handleSelectNode} 
                      />
                    </motion.div>
                  ))
                )}
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Main Area */}
      <main className="flex-1 flex flex-col min-w-0 bg-zinc-950 relative">
        {/* Toggle Sidebar Button (when closed) */}
        <AnimatePresence>
          {!isSidebarOpen && (
            <motion.button
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              onClick={() => setIsSidebarOpen(true)}
              className="absolute top-4 left-4 z-10 p-2 bg-zinc-900/80 backdrop-blur border border-zinc-800 rounded-lg text-zinc-400 hover:text-zinc-100 transition-all active:scale-95 shadow-lg cursor-pointer"
              title="Open Sidebar (Ctrl + \)"
            >
              <Menu className="w-5 h-5" />
            </motion.button>
          )}
        </AnimatePresence>

        {/* Area A: File List */}
        <div ref={parentRef} className="flex-1 overflow-y-auto custom-scrollbar p-6">
          {selectedItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-zinc-500">
              <FolderOpen className="w-12 h-12 mb-4 opacity-20" />
              <p>Select a folder from the sidebar to view files.</p>
            </div>
          ) : currentFiles.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-zinc-500">
              <Music className="w-12 h-12 mb-4 opacity-20" />
              <p>No audio files found in selected folders.</p>
            </div>
          ) : (
            <div className="max-w-4xl mx-auto pb-8">
              <div className="flex items-center justify-between mb-6 px-2">
                <h2 className="text-sm font-medium uppercase tracking-wider text-zinc-400">
                  {selectedItems.length === 1 ? selectedItems[0].path : `${selectedItems.length} Folders Selected`}
                </h2>
                <span className="text-xs text-zinc-500 font-mono">{currentFiles.length} tracks</span>
              </div>
              <div
                style={{
                  height: `${rowVirtualizer.getTotalSize()}px`,
                  width: '100%',
                  position: 'relative',
                }}
              >
                {rowVirtualizer.getVirtualItems().map((virtualItem) => {
                  const index = virtualItem.index;
                  const file = currentFiles[index];
                  const isCurrent = currentFileIndex === index;
                  const rootName = file.rootHandle?.name || '';
                  const displayPath = file.path ? `${rootName}/${file.path}` : rootName;
                  
                  return (
                    <div
                      key={virtualItem.key}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        height: `${virtualItem.size}px`,
                        transform: `translateY(${virtualItem.start}px)`,
                      }}
                      className="pb-1"
                    >
                      <div
                        onClick={() => playFile(index)}
                        className={`group flex items-center gap-4 p-3 rounded-xl cursor-pointer transition-all active:scale-[0.99] h-full ${
                          isCurrent 
                            ? 'bg-indigo-500/10 border border-indigo-500/20' 
                            : 'bg-zinc-900/30 hover:bg-zinc-900 border border-transparent hover:border-zinc-800'
                        }`}
                      >
                        <div className={`w-8 h-8 flex items-center justify-center rounded-full flex-shrink-0 ${isCurrent ? 'bg-indigo-500 text-white' : 'bg-zinc-800 text-zinc-400 group-hover:bg-zinc-700 group-hover:text-zinc-200'}`}>
                          {isCurrent && isPlaying ? (
                            <div className="flex gap-0.5 h-3 items-end">
                              <motion.div animate={{ height: ['4px', '12px', '4px'] }} transition={{ repeat: Infinity, duration: 0.8 }} className="w-1 bg-current rounded-full" />
                              <motion.div animate={{ height: ['8px', '4px', '12px', '8px'] }} transition={{ repeat: Infinity, duration: 0.9 }} className="w-1 bg-current rounded-full" />
                              <motion.div animate={{ height: ['12px', '8px', '4px', '12px'] }} transition={{ repeat: Infinity, duration: 0.7 }} className="w-1 bg-current rounded-full" />
                            </div>
                          ) : (
                            <Play className="w-3.5 h-3.5 ml-0.5" />
                          )}
                        </div>
                        <div className="flex flex-col min-w-0 flex-1">
                          <span className={`truncate text-sm font-medium ${isCurrent ? 'text-indigo-300' : 'text-zinc-300 group-hover:text-zinc-100'}`}>
                            {file.name}
                          </span>
                          {selectedItems.length > 1 && (
                            <span className="truncate text-[10px] text-zinc-500 mt-0.5">
                              {displayPath}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Area: Controls & Alarm */}
        <div className="h-32 bg-zinc-900/80 backdrop-blur-2xl border-t border-zinc-800/50 flex flex-shrink-0">
          {/* Player (Left) */}
          <div className="flex-1 border-r border-zinc-800/50 p-4 flex flex-col justify-center min-w-0">
            
            {/* Title above seek bar */}
            <div className="max-w-3xl mx-auto w-full mb-2 text-center">
              {currentFileIndex >= 0 && currentFiles[currentFileIndex] ? (
                <div className="truncate text-sm font-medium text-zinc-200">
                  {currentFiles[currentFileIndex].name}
                </div>
              ) : (
                <div className="text-sm font-medium text-zinc-500">No track selected</div>
              )}
            </div>

            {/* Progress Bar */}
            <div className="flex items-center gap-3 text-xs font-mono text-zinc-500 mb-3 max-w-3xl mx-auto w-full">
              <span>{formatTime(progress)}</span>
              <div className="flex-1 relative h-1.5 bg-zinc-800 rounded-full flex items-center group">
                <div 
                  className="absolute top-0 left-0 h-full bg-indigo-500 rounded-full pointer-events-none"
                  style={{ width: `${displayDuration ? (progress / displayDuration) * 100 : 0}%` }}
                />
                <input
                  type="range"
                  min={0}
                  max={displayDuration || 100}
                  value={progress}
                  onChange={handleSeek}
                  className="absolute inset-0 w-full h-full appearance-none bg-transparent cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:shadow-md [&::-webkit-slider-thumb]:transition-transform hover:[&::-webkit-slider-thumb]:scale-125 active:[&::-webkit-slider-thumb]:scale-110"
                />
              </div>
              <span>{formatTime(displayDuration)}</span>
            </div>

            {/* Controls */}
            <div className="flex items-center justify-center max-w-3xl mx-auto w-full relative">
              <div className="flex items-center gap-4 flex-shrink-0">
                <button 
                  onClick={toggleShuffle}
                  className={`p-2 rounded-full transition-all active:scale-95 cursor-pointer ${isShuffle ? 'text-indigo-400 bg-indigo-500/10' : 'text-zinc-500 hover:text-zinc-300'}`}
                  title="Shuffle"
                >
                  <Shuffle className="w-4 h-4" />
                </button>
                <button 
                  onClick={playPrev}
                  className="p-2.5 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 rounded-full transition-all active:scale-95 cursor-pointer"
                  title="Previous (Left Arrow)"
                >
                  <SkipBack className="w-5 h-5 fill-current" />
                </button>
                <button 
                  onClick={togglePlayPause}
                  className="w-12 h-12 flex items-center justify-center bg-zinc-100 text-zinc-950 hover:bg-white hover:scale-105 active:scale-95 rounded-full transition-all shadow-xl shadow-white/5 cursor-pointer"
                  title="Play/Pause (Space)"
                >
                  {isPlaying ? (
                    <Pause className="w-5 h-5 fill-current" />
                  ) : (
                    <Play className="w-5 h-5 fill-current ml-1" />
                  )}
                </button>
                <button 
                  onClick={playNext}
                  className="p-2.5 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 rounded-full transition-all active:scale-95 cursor-pointer"
                  title="Next (Right Arrow)"
                >
                  <SkipForward className="w-5 h-5 fill-current" />
                </button>
                <button 
                  onClick={toggleRepeat}
                  className={`p-2 rounded-full transition-all active:scale-95 cursor-pointer ${repeatMode > 0 ? 'text-indigo-400 bg-indigo-500/10' : 'text-zinc-500 hover:text-zinc-300'}`}
                  title={repeatMode === 2 ? "Repeat One" : repeatMode === 1 ? "Repeat All" : "Repeat Off"}
                >
                  {repeatMode === 2 ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
                </button>
                <div className="ml-2">
                  <SpeedInput
                    value={playbackSpeed}
                    onChange={setPlaybackSpeed}
                    onComplete={(val) => {
                      const num = parseFloat(val);
                      if (isNaN(num) || num <= 0) {
                        setPlaybackSpeed('1.00');
                      } else {
                        setPlaybackSpeed(num.toFixed(2));
                      }
                    }}
                    options={['0.50', '0.75', '1.00', '1.25', '1.50', '2.00']}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Alarm (Right) */}
          <div className="w-80 p-4 flex flex-col justify-center bg-zinc-900/30">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-zinc-400">
                <Clock className="w-4 h-4" />
                <span className="text-xs font-medium uppercase tracking-wider">Alarm</span>
              </div>
              {isAlarmActive && (
                <span className="text-[10px] text-indigo-400 font-medium bg-indigo-500/10 px-2 py-0.5 rounded-full">
                  {getNextAlarmString()}
                </span>
              )}
            </div>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2 flex-1">
                <TimeInput 
                  value={alarmHour}
                  onChange={setAlarmHour}
                  onComplete={(val) => handleAlarmChange(val, alarmMinute)}
                  options={Array.from({length: 24}, (_, i) => i.toString().padStart(2, '0'))}
                  placeholder="00"
                />
                <span className="text-zinc-500 font-bold">:</span>
                <TimeInput 
                  value={alarmMinute}
                  onChange={setAlarmMinute}
                  onComplete={(val) => handleAlarmChange(alarmHour, val)}
                  options={['00', '15', '30', '45']}
                  placeholder="00"
                />
              </div>
              <button
                onClick={toggleAlarm}
                className={`h-11 w-11 rounded-xl flex items-center justify-center transition-all active:scale-95 flex-shrink-0 cursor-pointer ${
                  isAlarmActive 
                    ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 hover:bg-indigo-500/30' 
                    : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700 border border-transparent'
                }`}
              >
                <BellRing className={`w-5 h-5 ${isAlarmActive ? 'animate-pulse' : ''}`} />
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* Error Modal */}
      <Modal isOpen={showErrorModal} onClose={() => setShowErrorModal(false)} title="Notice">
        <div className="flex flex-col">
          <p className="text-zinc-300 mb-6">{errorMessage}</p>
          <button
            onClick={() => setShowErrorModal(false)}
            className="self-end px-6 py-2 bg-zinc-800 text-zinc-100 font-medium rounded-xl hover:bg-zinc-700 transition-colors cursor-pointer"
          >
            Okay
          </button>
        </div>
      </Modal>
    </div>
  );
}
