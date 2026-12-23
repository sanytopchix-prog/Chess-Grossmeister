import React from 'react';
import { Palette, X } from 'lucide-react';
import type { ExtendedBoardTheme, PieceStyle } from '../types/chess';
import { BOARD_THEMES, getBoardThemeDef, PIECE_STYLES } from '../utils/customization';
import { ChessPieceSvg } from './ChessPieceSvg';

interface Props {
  open: boolean;
  boardTheme: ExtendedBoardTheme;
  pieceStyle: PieceStyle;
  onChangeBoardTheme: (theme: ExtendedBoardTheme) => void;
  onChangePieceStyle: (style: PieceStyle) => void;
  onClose: () => void;
}

export const CustomizationPanel: React.FC<Props> = ({
  open,
  boardTheme,
  pieceStyle,
  onChangeBoardTheme,
  onChangePieceStyle,
  onClose,
}) => {
  if (!open) return null;
  const activeBoard = getBoardThemeDef(boardTheme);

  return (
    <div className="bg-[#121A23] border border-[#D4A853]/40 rounded-2xl p-4 space-y-4 animate-subpanel-in">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Palette className="w-4 h-4 text-[#D4A853]" />
          <span>Оформление доски и фигур</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть оформление"
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/70 transition cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Board themes grid */}
      <div className="space-y-2">
        <p className="text-xs font-medium text-slate-400">Цвет доски ({BOARD_THEMES.length})</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
          {BOARD_THEMES.map((t) => {
            const active = t.id === boardTheme;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onChangeBoardTheme(t.id)}
                className={`p-2 rounded-xl border text-left transition cursor-pointer ${
                  active
                    ? 'bg-[#1D2836] border-[#D4A853]'
                    : 'bg-[#0E141B] border-slate-800 hover:border-slate-600'
                }`}
              >
                <div className="grid grid-cols-2 w-full aspect-square rounded-md overflow-hidden border border-black/30 mb-1.5">
                  <span style={{ backgroundColor: t.light }} />
                  <span style={{ backgroundColor: t.dark }} />
                  <span style={{ backgroundColor: t.dark }} />
                  <span style={{ backgroundColor: t.light }} />
                </div>
                <p className="text-[11px] font-medium text-slate-100 truncate text-center">
                  {t.label}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Piece styles grid */}
      <div className="space-y-2">
        <p className="text-xs font-medium text-slate-400">Стиль фигур ({PIECE_STYLES.length})</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {PIECE_STYLES.map((s) => {
            const active = s.id === pieceStyle;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onChangePieceStyle(s.id)}
                className={`p-2.5 rounded-xl border text-left transition cursor-pointer space-y-1.5 ${
                  active
                    ? 'bg-[#1D2836] border-[#D4A853]'
                    : 'bg-[#0E141B] border-slate-800 hover:border-slate-600'
                }`}
              >
                <div
                  className="grid grid-cols-2 rounded-lg overflow-hidden border border-black/25 p-1 gap-0.5"
                  style={{ backgroundColor: activeBoard.dark }}
                >
                  <div className="aspect-square flex items-center justify-center rounded-sm" style={{ backgroundColor: activeBoard.light }}>
                    <ChessPieceSvg type="n" color="w" style={s.id} className="w-[82%] h-[82%]" />
                  </div>
                  <div className="aspect-square flex items-center justify-center rounded-sm">
                    <ChessPieceSvg type="k" color="b" style={s.id} className="w-[82%] h-[82%]" />
                  </div>
                </div>
                <div>
                  <p className="text-xs font-semibold text-white">{s.label}</p>
                  <p className="text-[10px] text-slate-400 leading-tight">{s.description}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
