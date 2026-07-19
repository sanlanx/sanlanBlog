"use client";

import { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { LoaderCircle, Play } from 'lucide-react';
import { siteConfig } from '../siteConfig';

type MusicStatus = 'loading' | 'ready' | 'empty';

export default function SplashScreen() {
  const [show, setShow] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [musicStatus, setMusicStatus] = useState<MusicStatus>('loading');

  const exitSplash = useCallback(() => {
    setShow(false);
    sessionStorage.setItem('hasSeenSplash', 'true');

    setTimeout(() => {
      document.documentElement.classList.add('splash-seen');
    }, 500);
  }, []);

  useEffect(() => {
    setIsMounted(true);
    const hasSeenSplash = sessionStorage.getItem('hasSeenSplash') === 'true';

    if (siteConfig.musicAutoPlay) {
      setShow(true);

      const syncMusicStatus = () => {
        const status = document.documentElement.dataset.musicReady;
        setMusicStatus(status === 'ready' ? 'ready' : status === 'empty' ? 'empty' : 'loading');
      };
      const handleMusicReady = (event: Event) => {
        const detail = (event as CustomEvent<{ hasMusic: boolean }>).detail;
        setMusicStatus(detail?.hasMusic ? 'ready' : 'empty');
      };

      syncMusicStatus();
      window.addEventListener('music-ready', handleMusicReady);
      window.addEventListener('music-autoplay-started', exitSplash);

      if (document.documentElement.dataset.musicPlaying === 'true') exitSplash();

      return () => {
        window.removeEventListener('music-ready', handleMusicReady);
        window.removeEventListener('music-autoplay-started', exitSplash);
      };
    }

    if (!hasSeenSplash) {
      setShow(true);
      const timer = setTimeout(exitSplash, 2200);
      return () => clearTimeout(timer);
    }

    document.documentElement.classList.add('splash-seen');
  }, [exitSplash]);

  if (!isMounted) return null;

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key="splash-screen-container"
          exit={{ opacity: 0, scale: 1.1, filter: "blur(20px)" }}
          transition={{ duration: 0.8, ease: "easeInOut" }}
          className="fixed inset-0 z-[100000] flex flex-col items-center justify-center bg-white dark:bg-slate-950"
        >
          <div className="relative z-10 flex flex-col items-center">
            <div className="relative w-24 h-24 mb-8">
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
                className="absolute -inset-1.5 rounded-full bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 opacity-60 blur-[3px]"
              />
              <div className="relative w-full h-full rounded-full p-1.5 bg-white dark:bg-slate-900 shadow-xl">
                <img src={siteConfig.avatarUrl} alt="Avatar" className="w-full h-full rounded-full object-cover" />
              </div>
            </div>

            <h1 className="text-2xl font-black text-slate-800 dark:text-white mb-2 tracking-[0.2em] uppercase">
              {siteConfig.authorName}
            </h1>
            <p className="text-[10px] font-black text-slate-400 tracking-[0.5em] mb-12">INITIALIZING SYSTEM</p>

            <div className="w-40 h-[1.5px] bg-slate-200 dark:bg-slate-800 relative">
              <motion.div
                initial={{ width: "0%" }}
                animate={{ width: "100%" }}
                transition={{ duration: 1.8, ease: "easeInOut" }}
                className="absolute top-0 left-0 h-full bg-indigo-500 shadow-[0_0_12px_rgba(99,102,241,0.8)]"
              />
            </div>

            {siteConfig.musicAutoPlay && (
              <button
                type="button"
                onClick={exitSplash}
                disabled={musicStatus === 'loading'}
                className="mt-8 h-10 min-w-36 px-5 inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-500 text-white text-xs font-black shadow-lg shadow-indigo-500/25 transition-colors hover:bg-indigo-600 disabled:cursor-wait disabled:opacity-60"
              >
                {musicStatus === 'loading' ? <LoaderCircle size={15} className="animate-spin" /> : <Play size={15} fill="currentColor" />}
                {musicStatus === 'loading' ? '加载音乐中...' : '进入博客'}
              </button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
