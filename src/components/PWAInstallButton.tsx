import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        aria-label="앱으로 설치"
        className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg bg-[#181d2c] hover:bg-[#232a40] text-[#5ce8ff] border border-[#5ce8ff]/35 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#5ce8ff]"
      >
        <Download className="w-3.5 h-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">앱 설치</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          aria-label="홈 화면에 추가 안내"
          className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg bg-[#181d2c] hover:bg-[#232a40] text-[#5ce8ff] border border-[#5ce8ff]/35 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#5ce8ff]"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">앱 설치</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-xs rounded-2xl bg-[#141824] border border-white/[0.12] p-5 text-[#e5e9f5] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <h2 id="ios-install-title" className="text-sm font-semibold text-white">
                  아이폰 / 아이패드에 설치하기
                </h2>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="닫기"
                  className="p-1 rounded-md text-[#8c98b5] hover:text-white hover:bg-white/[0.08]"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-xs leading-relaxed text-[#c6d0e6]">
                <li className="flex items-center gap-1.5">
                  <span className="font-semibold text-[#5ce8ff]">1.</span>
                  Safari 하단의
                  <Share className="w-3.5 h-3.5 text-[#5ce8ff] inline shrink-0" aria-hidden="true" />
                  <strong className="text-white">공유</strong> 버튼을 누릅니다.
                </li>
                <li>
                  <span className="font-semibold text-[#5ce8ff]">2.</span>{' '}
                  목록을 내려 <strong className="text-white">홈 화면에 추가</strong>를 선택합니다.
                </li>
                <li>
                  <span className="font-semibold text-[#5ce8ff]">3.</span>{' '}
                  오른쪽 상단 <strong className="text-white">추가</strong>를 누르면 앱처럼 실행됩니다.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-lg bg-[#232a40] hover:bg-[#2d3652] py-2 text-xs font-medium text-white transition-colors"
              >
                확인
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
