"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import clsx from "clsx";

export interface LocalVideoPlayerProps {
  src: string;
  poster?: string;
  alt: string;
  maxWidth?: string;
  variant?: "default" | "ngopi";
}

function subscribeReducedMotion(callback: () => void): () => void {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getReducedMotionServerSnapshot(): boolean {
  return false;
}

export function LocalVideoPlayer({
  src,
  poster,
  alt,
  maxWidth,
  variant = "default",
}: LocalVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    video.muted = true;

    if (prefersReducedMotion) {
      video.pause();
      try {
        video.currentTime = 0;
      } catch {
        // Ignore seek errors before metadata loads
      }
      return;
    }

    if (typeof IntersectionObserver === "undefined") {
      void video.play().catch(() => {});
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            void video.play().catch(() => {});
          } else {
            video.pause();
          }
        }
      },
      { threshold: 0.15 },
    );

    observer.observe(video);
    return () => observer.disconnect();
  }, [prefersReducedMotion, src]);

  const frameClass =
    variant === "ngopi"
      ? "rounded-xl sm:rounded-2xl overflow-hidden mx-auto w-full"
      : "rounded-xl overflow-hidden mx-auto w-full border border-gray-200 mb-7";

  const style = maxWidth ? { maxWidth } : undefined;

  return (
    <div className={clsx(frameClass)} style={style}>
      {prefersReducedMotion && poster ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={poster}
          alt={alt}
          loading="lazy"
          className="block w-full h-auto"
        />
      ) : (
        <video
          ref={videoRef}
          src={src}
          poster={poster}
          aria-label={alt}
          autoPlay={!prefersReducedMotion}
          loop
          muted
          playsInline
          preload="metadata"
          className="block w-full h-auto"
        />
      )}
    </div>
  );
}
