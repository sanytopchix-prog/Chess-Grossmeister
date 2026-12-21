import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Megaphone, Pin, RefreshCw, Search, X } from 'lucide-react';
import type { AnnouncementCategory, AnnouncementRecord } from '../types/chess';
import {
  ANNOUNCEMENT_CATEGORIES,
  formatAnnouncementCategoryLabel,
} from '../utils/adminValidation';

interface Props {
  announcements: AnnouncementRecord[];
  loading: boolean;
  onRefresh: () => void;
}

function formatNewsDate(ms: number): string {
  try {
    return new Date(ms).toLocaleDateString('ru-RU', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

function getCategoryAccent(category: AnnouncementCategory): string {
  switch (category) {
    case 'tournament':
      return 'text-[#D4A853]';
    case 'update':
      return 'text-sky-300';
    case 'guide':
      return 'text-emerald-300';
    case 'club':
    default:
      return 'text-slate-300';
  }
}

export const ClubNewsSection: React.FC<Props> = ({
  announcements,
  loading,
  onRefresh,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'all' | AnnouncementCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeArticle, setActiveArticle] = useState<AnnouncementRecord | null>(null);

  useEffect(() => {
    if (!activeArticle) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveArticle(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeArticle]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return announcements.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.body.toLowerCase().includes(q) ||
        item.authorName.toLowerCase().includes(q)
      );
    });
  }, [announcements, categoryFilter, searchQuery]);

  const featured = filtered.find((a) => a.pinned) || null;
  const rest = featured
    ? filtered.filter((a) => a.announcementId !== featured.announcementId)
    : filtered;

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center justify-between sm:justify-start gap-1 overflow-x-auto bg-[#121A23] border border-slate-800 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`min-h-[36px] px-2.5 sm:px-3 rounded-lg text-[11px] sm:text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
              categoryFilter === 'all'
                ? 'bg-[#D4A853] text-[#0E141B]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Все
          </button>
          {ANNOUNCEMENT_CATEGORIES.map((cat) => {
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`min-h-[36px] px-2.5 sm:px-3 rounded-lg text-[11px] sm:text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'bg-[#D4A853] text-[#0E141B]' : 'text-slate-300 hover:text-white'
                }`}
              >
                {formatAnnouncementCategoryLabel(cat)}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 md:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Поиск новостей…"
              className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-xl bg-[#121A23] border border-slate-700 focus:border-[#D4A853] focus:outline-none text-xs text-white placeholder:text-slate-500"
            />
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onRefresh}
            className="min-h-[40px] px-3 rounded-xl bg-[#161F29] border border-slate-700 hover:border-slate-500 text-xs font-semibold text-slate-200 flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Обновить</span>
          </button>
        </div>
      </div>

      {loading && announcements.length === 0 ? (
        <div className="bg-[#121A23] border border-slate-800 rounded-2xl p-10 text-center text-sm text-slate-400">
          Загрузка новостей клуба...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-[#121A23] border border-slate-800 rounded-2xl p-10 text-center space-y-2">
          <Megaphone className="w-9 h-9 text-slate-600 mx-auto" />
          <p className="text-sm text-slate-300">
            {announcements.length === 0
              ? 'Новостей пока нет. Скоро здесь появятся анонсы турниров и заметки клуба.'
              : 'По выбранному фильтру новости не найдены.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {featured && (
            <button
              type="button"
              onClick={() => setActiveArticle(featured)}
              className="w-full text-left bg-[#161F29] border border-[#D4A853]/45 hover:border-[#D4A853] rounded-2xl p-5 sm:p-6 transition cursor-pointer group"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2">
                <span className="flex items-center gap-1.5 text-[#D4A853] font-semibold">
                  <Pin className="w-3.5 h-3.5" />
                  <span>Закреплено · {formatAnnouncementCategoryLabel(featured.category)}</span>
                </span>
                <span className="flex items-center gap-1 text-slate-400 font-mono-tabular">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>{formatNewsDate(featured.createdAtMs)}</span>
                </span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white group-hover:text-[#D4A853] transition">
                {featured.title}
              </h2>
              <p className="text-sm text-slate-300 mt-2 line-clamp-3 whitespace-pre-line">
                {featured.body}
              </p>
              <p className="text-xs text-slate-500 mt-3">
                {featured.authorName} · Читать полностью →
              </p>
            </button>
          )}

          {rest.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {rest.map((item) => (
                <button
                  key={item.announcementId}
                  type="button"
                  onClick={() => setActiveArticle(item)}
                  className="text-left bg-[#121A23] border border-slate-800 hover:border-slate-600 rounded-2xl p-5 transition flex flex-col justify-between gap-3 cursor-pointer group"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs mb-2">
                      <span className={`font-semibold flex items-center gap-1 ${getCategoryAccent(item.category)}`}>
                        {item.pinned && <Pin className="w-3 h-3" />}
                        <span>{formatAnnouncementCategoryLabel(item.category)}</span>
                      </span>
                      <span className="text-slate-500 font-mono-tabular">
                        {formatNewsDate(item.createdAtMs)}
                      </span>
                    </div>
                    <h3 className="font-display text-xl font-bold text-white group-hover:text-[#D4A853] transition">
                      {item.title}
                    </h3>
                    <p className="text-xs text-slate-300 mt-1.5 line-clamp-3 whitespace-pre-line">
                      {item.body}
                    </p>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-800/70">
                    <span>{item.authorName}</span>
                    <span className="text-slate-400 group-hover:text-[#D4A853] transition">
                      Открыть →
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Editorial Reader Modal */}
      {activeArticle && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setActiveArticle(null)}
        >
          <article
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[85vh] overflow-y-auto bg-[#121A23] border border-slate-700 rounded-2xl p-6 sm:p-8 space-y-4 animate-modal-in club-scroll"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className={`font-semibold flex items-center gap-1 ${getCategoryAccent(activeArticle.category)}`}>
                  {activeArticle.pinned && <Pin className="w-3.5 h-3.5" />}
                  <span>{formatAnnouncementCategoryLabel(activeArticle.category)}</span>
                </span>
                <span className="text-slate-600">·</span>
                <span className="text-slate-400 font-mono-tabular">
                  {formatNewsDate(activeArticle.createdAtMs)}
                </span>
              </div>
              <button
                type="button"
                aria-label="Закрыть"
                onClick={() => setActiveArticle(null)}
                className="text-slate-400 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <h2 className="font-display text-3xl sm:text-4xl font-bold text-white leading-tight">
              {activeArticle.title}
            </h2>

            <p className="text-xs text-slate-400 border-b border-slate-800 pb-3">
              Автор: <span className="text-slate-200 font-medium">{activeArticle.authorName}</span>
            </p>

            <div className="text-sm sm:text-base text-slate-200 leading-relaxed whitespace-pre-line">
              {activeArticle.body}
            </div>

            <div className="pt-4 border-t border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setActiveArticle(null)}
                className="min-h-[40px] px-5 rounded-xl bg-[#161F29] border border-slate-700 hover:border-[#D4A853] text-xs font-semibold text-white cursor-pointer"
              >
                Закрыть
              </button>
            </div>
          </article>
        </div>
      )}
    </div>
  );
};
