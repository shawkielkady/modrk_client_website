import { useEffect, useRef, useState, useCallback } from "react";
import Hls from "hls.js";
import { AlertCircle, RefreshCw } from "lucide-react";
import CircularStreamLoader from "./CircularStreamLoader";

function captureVideoFrame(video) {
  if (
    !video ||
    video.readyState < 2 ||
    !video.videoWidth ||
    !video.videoHeight
  ) {
    return null;
  }

  try {
    const maxWidth = 640;
    const scale =
      video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
    const width = Math.max(1, Math.round(video.videoWidth * scale));
    const height = Math.max(1, Math.round(video.videoHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.drawImage(video, 0, 0, width, height);
    return canvas.toDataURL("image/jpeg", 0.78);
  } catch {
    // Canvas capture may be blocked by CORS on cross-origin streams
    return null;
  }
}

export default function HlsPlayer({
  src,
  autoPlay = true,
  muted = true,
  controls = true,
  playsInline = true,
  isFullscreen = false,
  hideInternalLoader = false,
  hideErrorOverlay = false,
  compact = false,
  videoClassName = "",
  onLoadStateChange,
  onLastFrame,
  className = "",
}) {
  const videoRef = useRef(null);
  const hlsRef = useRef(null);
  const hasPlayedRef = useRef(false);
  const onLoadStateChangeRef = useRef(onLoadStateChange);
  const onLastFrameRef = useRef(onLastFrame);

  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState(55);
  const [hasRenderedFrame, setHasRenderedFrame] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    onLoadStateChangeRef.current = onLoadStateChange;
  }, [onLoadStateChange]);

  useEffect(() => {
    onLastFrameRef.current = onLastFrame;
  }, [onLastFrame]);

  const handleManualRetry = useCallback(() => {
    hasPlayedRef.current = false;
    setError(null);
    setLoading(true);
    setProgress(55);
    setHasRenderedFrame(false);
    onLoadStateChangeRef.current?.({
      loading: true,
      progress: 55,
      error: null,
    });
    setRetryKey((prev) => prev + 1);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;

    let hls = null;
    let retryTimer = null;
    let manifestRetries = 0;
    let isCleanedUp = false;
    const MAX_MANIFEST_RETRIES = 6;
    hasPlayedRef.current = false;

    const notify = (state) => {
      if (!isCleanedUp) {
        onLoadStateChangeRef.current?.(state);
      }
    };

    const markReady = () => {
      if (isCleanedUp) return;
      hasPlayedRef.current = true;
      setHasRenderedFrame(true);
      setProgress(100);
      setLoading(false);
      setError(null);
      notify({ loading: false, progress: 100, error: null });
    };

    const markBuffering = (pct) => {
      if (isCleanedUp) return;
      setLoading(true);
      if (typeof pct === "number") {
        setProgress(pct);
        notify({ loading: true, progress: pct, error: null });
      } else {
        notify({ loading: true, progress: hasPlayedRef.current ? 85 : 60, error: null });
      }
    };

    const markError = (message) => {
      if (isCleanedUp) return;
      setError(message);
      setLoading(false);
      notify({ loading: false, progress: 0, error: message });
    };

    const handleWaiting = () => {
      markBuffering(hasPlayedRef.current ? 85 : undefined);
    };

    const handleStalled = () => {
      markBuffering(hasPlayedRef.current ? 85 : undefined);
    };

    const handlePlaying = () => {
      markReady();
    };

    const handleTimeUpdate = () => {
      if (!hasPlayedRef.current && video.currentTime > 0) {
        markReady();
      }
    };

    const handleCanPlayOrLoadedData = () => {
      if (isCleanedUp || hasPlayedRef.current) return;
      if (autoPlay) {
        video.play().catch(() => {
          // If autoplay is blocked by the browser, don't trap the loader over a ready frame
          markReady();
        });
      } else {
        markReady();
      }
    };

    video.addEventListener("waiting", handleWaiting);
    video.addEventListener("stalled", handleStalled);
    video.addEventListener("playing", handlePlaying);
    video.addEventListener("timeupdate", handleTimeUpdate);
    video.addEventListener("canplay", handleCanPlayOrLoadedData);
    video.addEventListener("loadeddata", handleCanPlayOrLoadedData);

    const removeVideoListeners = () => {
      video.removeEventListener("waiting", handleWaiting);
      video.removeEventListener("stalled", handleStalled);
      video.removeEventListener("playing", handlePlaying);
      video.removeEventListener("timeupdate", handleTimeUpdate);
      video.removeEventListener("canplay", handleCanPlayOrLoadedData);
      video.removeEventListener("loadeddata", handleCanPlayOrLoadedData);
    };

    if (Hls.isSupported()) {
      hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        liveDurationInfinity: true,
        liveSyncDurationCount: 3,
        liveMaxLatencyDurationCount: 8,
        maxBufferLength: 30,
        maxMaxBufferLength: 60,
        backBufferLength: 10,
        nudgeOffset: 0.1,
        nudgeMaxRetry: 5,
        manifestLoadingTimeOut: 10000,
        manifestLoadingMaxRetry: 5,
        levelLoadingTimeOut: 10000,
        levelLoadingMaxRetry: 5,
      });

      hlsRef.current = hls;
      notify({ loading: true, progress: 55, error: null });
      hls.loadSource(src);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (isCleanedUp) return;
        manifestRetries = 0;
        markBuffering(75);
        if (autoPlay) {
          video.play().catch(() => {
            // Autoplay might require muted or user interaction; handled on canplay/loadeddata
          });
        }
      });

      hls.on(Hls.Events.FRAG_LOADING, () => {
        if (!isCleanedUp && !hasPlayedRef.current) {
          setProgress(82);
          notify({ loading: true, progress: 82, error: null });
        }
      });

      hls.on(Hls.Events.FRAG_LOADED, () => {
        if (!isCleanedUp && !hasPlayedRef.current) {
          setProgress(92);
          notify({ loading: true, progress: 92, error: null });
        }
      });

      hls.on(Hls.Events.FRAG_BUFFERED, () => {
        if (!isCleanedUp && !hasPlayedRef.current) {
          setProgress(92);
          notify({ loading: true, progress: 92, error: null });
        }
      });

      hls.on(Hls.Events.ERROR, (_, data) => {
        if (isCleanedUp) return;

        // Non-fatal errors: auto-nudge or startLoad
        if (!data.fatal) {
          if (data.details === "bufferStalledError") {
            hls.startLoad();
            if (video.paused && !video.ended) {
              video.play().catch(() => {});
            }
          }
          return;
        }

        console.error("Fatal HLS Error:", data);

        // When manifest is 404 (FFmpeg is still initializing first segment), retry after 1.5s
        if (data.details === "manifestLoadError") {
          if (manifestRetries < MAX_MANIFEST_RETRIES) {
            manifestRetries += 1;
            const retryProgress = Math.min(72, 55 + manifestRetries * 3);
            markBuffering(retryProgress);
            retryTimer = setTimeout(() => {
              if (!isCleanedUp && hls) {
                hls.loadSource(src);
              }
            }, 1500);
            return;
          }
          markError(
            "جاري تهيئة البث المباشر على السيرفر... يرجى الانتظار أو إعادة المحاولة",
          );
          return;
        }

        switch (data.type) {
          case Hls.ErrorTypes.NETWORK_ERROR:
            console.warn("Fatal HLS Network Error, attempting reload...");
            hls.startLoad();
            break;
          case Hls.ErrorTypes.MEDIA_ERROR:
            console.warn("Fatal HLS Media Error, recovering...");
            hls.recoverMediaError();
            break;
          default:
            hls.destroy();
            hlsRef.current = null;
            markError("حدث خطأ أثناء تشغيل البث المباشر");
            break;
        }
      });
    } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
      // Native Safari / iOS HLS playback
      notify({ loading: true, progress: 55, error: null });
      video.src = src;

      const handleLoadedMetadata = () => {
        if (isCleanedUp) return;
        markBuffering(75);
        if (autoPlay) {
          video.play().catch(() => {});
        }
      };

      const handleNativeError = () => {
        markError("تعذر تشغيل البث المباشر في هذا المتصفح");
      };

      video.addEventListener("loadedmetadata", handleLoadedMetadata);
      video.addEventListener("error", handleNativeError);

      return () => {
        if (onLastFrameRef.current && hasPlayedRef.current) {
          const frame = captureVideoFrame(video);
          if (frame) onLastFrameRef.current(frame);
        }
        isCleanedUp = true;
        clearTimeout(retryTimer);
        removeVideoListeners();
        video.removeEventListener("loadedmetadata", handleLoadedMetadata);
        video.removeEventListener("error", handleNativeError);
        video.removeAttribute("src");
        video.load();
      };
    } else {
      markError("متصفحك لا يدعم تشغيل بث الفيديو المباشر بصيغة HLS");
    }

    return () => {
      if (onLastFrameRef.current && hasPlayedRef.current) {
        const frame = captureVideoFrame(video);
        if (frame) onLastFrameRef.current(frame);
      }
      isCleanedUp = true;
      clearTimeout(retryTimer);
      removeVideoListeners();

      if (hls) {
        hls.destroy();
        hlsRef.current = null;
      }

      video.removeAttribute("src");
      video.load();
    };
  }, [src, autoPlay, retryKey]);

  return (
    <div
      className={`relative w-full h-full ${
        compact
          ? ""
          : isFullscreen
            ? "min-h-0"
            : "min-h-[280px] sm:min-h-[400px]"
      } flex items-center justify-center bg-black ${className}`}
    >
      {!hideInternalLoader && loading && !error && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/75 pointer-events-none">
          <CircularStreamLoader progress={progress} />
        </div>
      )}

      {error && !hideErrorOverlay && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-black/90 text-white p-6 text-center">
          <AlertCircle className="w-10 h-10 text-red-400" />
          <p className="text-sm sm:text-base font-bold text-red-200 max-w-md">
            {error}
          </p>
          <button
            type="button"
            onClick={handleManualRetry}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-white text-xs sm:text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer mt-1 shadow-lg"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            إعادة المحاولة
          </button>
        </div>
      )}

      <video
        ref={videoRef}
        controls={controls}
        controlsList="nofullscreen"
        autoPlay={autoPlay}
        muted={muted}
        playsInline={playsInline}
        crossOrigin={onLastFrame ? "anonymous" : undefined}
        className={`${
          videoClassName ||
          `w-full object-contain ${
            isFullscreen ? "h-full max-h-full" : "h-auto max-h-[75vh]"
          }`
        } bg-black transition-opacity duration-200 ${
          loading && !hasRenderedFrame ? "opacity-0" : "opacity-100"
        }`}
      />
    </div>
  );
}
