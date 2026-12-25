"use client";

import { useRef } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { ArrowRight, X } from "lucide-react";

export function NgopiWhisperDialog({
  open,
  onOpenChange,
  enterUrl,
  loading,
  error,
  onRetry,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  enterUrl: string | null;
  loading: boolean;
  error: string;
  onRetry: () => void;
}) {
  const popupRef = useRef<HTMLDivElement>(null);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="ngopi-whisper-backdrop fixed inset-0 z-50" />
        <div className="fixed inset-0 z-50 flex items-center justify-center p-5 pointer-events-none">
          <Dialog.Popup
            ref={popupRef}
            initialFocus={popupRef}
            data-testid="ngopi-whisper-dialog"
            className="ngopi-whisper-popup pointer-events-auto relative w-full max-w-[384px] rounded-[24px] bg-[#fbfcf8] border border-[#dce7d5] p-6 sm:p-7 shadow-2xl text-[#1f291c] focus-visible:outline-none"
          >
            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex gap-1" aria-hidden="true">
                <span className="size-2.5 rounded-b-[3px] bg-[#eb9234]" />
                <span className="size-2.5 rounded-b-[3px] bg-[#eb9234]/75" />
                <span className="size-2.5 rounded-b-[3px] bg-[#eb9234]/50" />
              </div>

              <Dialog.Close
                aria-label="Tutup"
                className="-mr-1.5 -mt-1.5 inline-flex size-9 items-center justify-center rounded-full text-[#4a5b44]/65 hover:text-[#1f291c] hover:bg-[#eff5ea] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <X className="size-4" aria-hidden="true" />
              </Dialog.Close>
            </div>

            <Dialog.Title className="text-xl leading-snug font-bold tracking-[-0.4px] text-[#1f291c]">
              Kamu nemu pintu belakangnya.
            </Dialog.Title>

            <Dialog.Description className="mt-2 text-sm sm:text-base leading-relaxed text-[#4a5b44]">
              Mau mampir ngopi? Di balik sini ada ruang catatan pribadi di luar
              portofolio — cerita sederhana dan hal-hal kecil yang layak
              disimpan.
            </Dialog.Description>

            {error ? (
              <p
                role="alert"
                className="mt-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2"
              >
                {error}
              </p>
            ) : null}

            <div className="mt-6 flex flex-col gap-2">
              {enterUrl ? (
                <a
                  href={enterUrl}
                  data-testid="ngopi-whisper-enter"
                  className="ngopi-whisper-cta inline-flex items-center justify-center gap-2 min-h-11 px-5 rounded-[16px] bg-accent hover:bg-accent-hover text-white text-sm font-semibold shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  <span>Masuk ke #NulisAjaDulu</span>
                  <ArrowRight className="size-4" aria-hidden="true" />
                </a>
              ) : error ? (
                <button
                  type="button"
                  onClick={onRetry}
                  className="ngopi-whisper-cta inline-flex items-center justify-center gap-2 min-h-11 px-5 rounded-[16px] bg-accent hover:bg-accent-hover text-white text-sm font-semibold shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  Coba lagi
                </button>
              ) : (
                <button
                  type="button"
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-2 min-h-11 px-5 rounded-[16px] bg-accent/80 text-white text-sm font-semibold cursor-wait"
                >
                  Membuka pintu…
                </button>
              )}

              <Dialog.Close className="inline-flex items-center justify-center min-h-10 px-4 rounded-[14px] text-sm font-medium text-[#4a5b44]/80 hover:text-[#1f291c] hover:bg-[#eff5ea] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                Nanti aja
              </Dialog.Close>
            </div>
          </Dialog.Popup>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
