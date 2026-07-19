import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Download, Link2, LoaderCircle, Music2, Trash2 } from 'lucide-react';

type BilibiliSong = {
  id: string;
  name: string;
  artist?: string;
  cover?: string;
  url: string;
};

export default function MusicSection({ formData, handleUpdate, pushToQueue, musicDetails, queryMusic, queryLoading, queryResult, confirmAddMusic, removeSong, importBilibiliMusic, bilibiliImportLoading, removeBilibiliMusic, musicApiBase }: any) {
  const [bilibiliUrl, setBilibiliUrl] = useState('');
  const [bilibiliName, setBilibiliName] = useState('');

  const handleBilibiliImport = async () => {
    const imported = await importBilibiliMusic(bilibiliUrl, bilibiliName);
    if (imported) {
      setBilibiliUrl('');
      setBilibiliName('');
    }
  };

  return (
    <motion.section initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} className="bg-white/40 dark:bg-slate-900/40 backdrop-blur-2xl border border-white/50 dark:border-slate-800/50 rounded-[40px] p-8 shadow-2xl">
      <h2 className="text-xl font-black text-slate-800 dark:text-white mb-8">🎵 歌单管理与查询</h2>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
        <div className="space-y-3">
          <p className="text-[10px] font-black text-slate-400 uppercase ml-1 mb-4">当前绑定的网易云 ID ({formData.cloudMusicIds.length})</p>
          <div className="max-h-[400px] overflow-y-auto pr-2 space-y-2 custom-scrollbar">
            {formData.cloudMusicIds.map((id: string, index: number) => {
              const detail = musicDetails[id];
              return (
                <div key={index} className="flex justify-between items-center p-3 bg-white/40 dark:bg-slate-800/40 rounded-2xl border border-white/20 group">
                  <div className="flex items-center gap-3">
                    {detail?.cover ? (
                      <img src={detail.cover} alt="cover" className="w-10 h-10 rounded-lg object-cover shadow-sm" />
                    ) : (
                      <div className="w-10 h-10 rounded-lg bg-slate-200 dark:bg-slate-700 animate-pulse flex items-center justify-center text-xs">💿</div>
                    )}
                    <div className="flex flex-col">
                      {detail ? (
                        <>
                          <span className={`text-sm font-bold line-clamp-1 ${detail.error ? 'text-red-500' : 'text-slate-800 dark:text-white'}`}>{detail.name}</span>
                          {!detail.error && <span className="text-[10px] text-slate-500 font-medium">{detail.artist}</span>}
                        </>
                      ) : (
                        <span className="text-xs text-slate-400">正在解析...</span>
                      )}
                      <span className="text-[10px] font-mono text-pink-500 mt-0.5">#{id}</span>
                    </div>
                  </div>
                  <button onClick={() => removeSong(index)} className="w-8 h-8 shrink-0 rounded-lg bg-red-500/10 text-red-500 opacity-0 group-hover:opacity-100 transition-all hover:bg-red-500 hover:text-white flex items-center justify-center">✕</button>
                </div>
              );
            })}
          </div>

          <div className="pt-6 mt-6 border-t border-slate-200/70 dark:border-slate-700/70">
            <p className="text-[10px] font-black text-slate-400 uppercase ml-1 mb-4">Bilibili 本地音频 ({formData.bilibiliMusic?.length || 0})</p>
            <div className="max-h-[320px] overflow-y-auto pr-2 space-y-3 custom-scrollbar">
              {(formData.bilibiliMusic || []).map((song: BilibiliSong) => (
                <div key={song.id} className="p-3 bg-white/40 dark:bg-slate-800/40 rounded-2xl border border-white/20 group">
                  <div className="flex items-center gap-3">
                    {song.cover ? (
                      <img src={song.cover} alt="cover" className="w-10 h-10 rounded-lg object-cover shadow-sm" referrerPolicy="no-referrer" />
                    ) : (
                      <div className="w-10 h-10 rounded-lg bg-slate-200 dark:bg-slate-700 flex items-center justify-center">
                        <Music2 size={18} className="text-slate-500" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-slate-800 dark:text-white truncate">{song.name}</p>
                      <p className="text-[10px] text-slate-500 truncate">{song.artist || 'Bilibili'} · 歌词：无</p>
                    </div>
                    <button onClick={() => removeBilibiliMusic(song.id)} title="删除本地音频" aria-label={`删除 ${song.name}`} className="w-8 h-8 shrink-0 rounded-lg bg-red-500/10 text-red-500 opacity-70 group-hover:opacity-100 transition-all hover:bg-red-500 hover:text-white flex items-center justify-center">
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <audio controls preload="none" src={musicApiBase ? `${musicApiBase}/api/music/bilibili/${encodeURIComponent(song.id)}/audio` : song.url} className="w-full h-8 mt-3" />
                </div>
              ))}
              {(!formData.bilibiliMusic || formData.bilibiliMusic.length === 0) && (
                <div className="h-20 flex items-center justify-center text-xs text-slate-400">暂无 Bilibili 音频</div>
              )}
            </div>
          </div>
        </div>

        <div className="bg-slate-100/50 dark:bg-slate-800/50 rounded-3xl p-6 space-y-6">
          <div className="space-y-4">
            <p className="text-[10px] font-black text-slate-400 uppercase">从 Bilibili 导入音频</p>
            <div className="relative">
              <Link2 size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
              <input type="url" placeholder="Bilibili 视频链接" value={bilibiliUrl} onChange={e => setBilibiliUrl(e.target.value)} disabled={bilibiliImportLoading} className="w-full bg-white dark:bg-slate-900 border-none rounded-2xl pl-11 pr-4 py-3 text-sm outline-none shadow-sm disabled:opacity-60" />
            </div>
            <div className="relative">
              <Music2 size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
              <input type="text" maxLength={100} placeholder="自定义音频名称" value={bilibiliName} onChange={e => setBilibiliName(e.target.value)} disabled={bilibiliImportLoading} className="w-full bg-white dark:bg-slate-900 border-none rounded-2xl pl-11 pr-4 py-3 text-sm outline-none shadow-sm disabled:opacity-60" />
            </div>
            <button onClick={handleBilibiliImport} disabled={bilibiliImportLoading || !bilibiliUrl.trim() || !bilibiliName.trim()} className="w-full py-3 bg-pink-500 text-white rounded-2xl text-xs font-black shadow-lg shadow-pink-500/20 disabled:opacity-50 flex items-center justify-center gap-2">
              {bilibiliImportLoading ? <LoaderCircle size={16} className="animate-spin" /> : <Download size={16} />}
              {bilibiliImportLoading ? "正在提取并保存..." : "导入 Bilibili 音频"}
            </button>
          </div>

          <div className="border-t border-slate-200/70 dark:border-slate-700/70" />

          <p className="text-[10px] font-black text-slate-400 uppercase">校验并添加新 ID</p>
          <div className="flex gap-2">
            <input type="text" placeholder="输入歌曲 ID" value={formData.newMusicId} onChange={e => handleUpdate('newMusicId', e.target.value)} className="flex-1 bg-white dark:bg-slate-900 border-none rounded-2xl px-4 py-3 text-sm outline-none shadow-sm" />
            <button onClick={queryMusic} disabled={queryLoading} className="px-6 py-3 bg-pink-500 text-white rounded-2xl text-xs font-black shadow-lg shadow-pink-500/20 disabled:opacity-50">
              {queryLoading ? "请求中..." : "真实查询"}
            </button>
          </div>

          <AnimatePresence>
            {queryResult && !queryResult.error && (
              <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="p-3 bg-white dark:bg-slate-900 rounded-2xl border-2 border-green-500/30 flex justify-between items-center shadow-xl">
                <div className="flex items-center gap-3">
                  <img src={queryResult.cover} alt="cover" className="w-10 h-10 rounded-lg object-cover" />
                  <div>
                    <p className="text-[10px] font-black text-green-600">获取成功</p>
                    <p className="text-xs font-bold line-clamp-1">{queryResult.name}</p>
                  </div>
                </div>
                <button onClick={confirmAddMusic} className="px-3 py-2 bg-green-500 text-white rounded-xl text-[10px] font-black shrink-0 hover:bg-green-600 transition-colors">存入列表</button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* 【核心修复】：加上了真正的更新 key (cloudMusicIds) 和新数组 */}
          <button
            onClick={() => pushToQueue('网易云歌单', 'cloudMusicIds', formData.cloudMusicIds)}
            className="w-full py-4 bg-indigo-500 text-white rounded-2xl text-sm font-black shadow-xl mt-4 active:scale-95 transition-all"
          >
            暂存音乐修改
          </button>
        </div>
      </div>
    </motion.section>
  );
}
