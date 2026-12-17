import { BrowserQRCodeReader } from '@zxing/browser';
import { useEffect, useRef, useState } from 'react';

import { CloseIcon } from '@/components/ui/icons';

export function QrScanner({
  onDetected,
  onClose,
}: {
  onDetected: (value: string) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    let handled = false;
    let stopScanner: (() => void) | undefined;
    const reader = new BrowserQRCodeReader();
    const video = videoRef.current;

    if (!video || !navigator.mediaDevices?.getUserMedia) {
      setError('Kamera tidak tersedia. Masukkan serial number secara manual.');
      return;
    }

    void reader
      .decodeFromVideoDevice(undefined, video, (result) => {
        const value = result?.getText().trim();
        if (active && !handled && value) {
          handled = true;
          onDetected(value);
        }
      })
      .then((controls) => {
        if (!active) controls.stop();
        else stopScanner = () => controls.stop();
      })
      .catch(() => {
        if (active) setError('Kamera tidak dapat diakses. Periksa izin kamera atau masukkan serial number.');
      });

    return () => {
      active = false;
      stopScanner?.();
    };
  }, [onDetected]);

  return (
    <section className="bg-ink rounded-xl p-3 text-white" aria-label="Pemindai QR mesin">
      <div className="relative overflow-hidden rounded-lg bg-black">
        <video ref={videoRef} className="aspect-video w-full object-cover" muted playsInline />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-[20%] rounded-lg border-2 border-emerald-400"
        />
      </div>
      <div className="mt-3 flex items-start gap-3">
        <p role={error ? 'alert' : undefined} className="mr-auto text-sm">
          {error || 'Arahkan kamera ke QR code serial number mesin.'}
        </p>
        <button
          type="button"
          aria-label="Tutup pemindai"
          onClick={onClose}
          className="rounded-lg p-2"
        >
          <CloseIcon className="size-5" />
        </button>
      </div>
    </section>
  );
}
