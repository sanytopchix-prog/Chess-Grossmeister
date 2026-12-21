import React from 'react';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Непредвиденная ошибка приложения',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0E141B] text-[#F1F5F9] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#161F29] border border-slate-700/60 rounded-2xl p-6 text-center space-y-4">
            <h1 className="font-display text-2xl font-bold text-white">Произошёл сбой</h1>
            <p className="text-sm text-slate-300 break-words">
              {this.state.message.startsWith('{')
                ? 'Ошибка синхронизации с облачной базой данных. Попробуйте обновить страницу.'
                : this.state.message}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-lg bg-[#D4A853] text-[#0E141B] font-semibold text-sm hover:brightness-110 transition cursor-pointer"
            >
              Перезагрузить клуб
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
