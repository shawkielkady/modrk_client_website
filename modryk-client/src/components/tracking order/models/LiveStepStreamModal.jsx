import { useEffect, useState, useCallback, useMemo } from "react";
import { AlertCircle, Loader2, RefreshCw, Video, X } from "lucide-react";
import {
  startStreamApi,
  stopViewerApi,
  stopViewerBeacon,
  sendHeartbeatApi,
} from "../../streaming/streamingApi";
import HlsPlayer from "../../streaming/HlsPlayer";

function generateViewerId() {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `v_${crypto.randomUUID().replace(/-/g, "")}`;
  }
  return `v_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;
}

export default function LiveStepStreamModal({ step, orderId, onClose }) {
  const rtspUrl = step?.live_url;
  const isMissingUrl = !rtspUrl || rtspUrl === "null";

  const [hlsUrl, setHlsUrl] = useState(null);
  const [loading, setLoading] = useState(!isMissingUrl);
  const [streamError, setStreamError] = useState(null);
  const [retryIndex, setRetryIndex] = useState(0);

  const error = isMissingUrl
    ? "رابط البث المباشر غير متوفر لهذه الخطوة"
    : streamError;

  const safeCameraId = useMemo(() => {
    const raw = orderId
      ? `order_${orderId}_step_${step?.id || "stream"}`
      : `step_${step?.id || "stream"}`;
    return raw.replace(/[^a-zA-Z0-9_-]/g, "_");
  }, [orderId, step?.id]);

  const handleRetry = useCallback(() => {
    setStreamError(null);
    setLoading(true);
    setRetryIndex((prev) => prev + 1);
  }, []);

  useEffect(() => {
    if (isMissingUrl) {
      return;
    }

    const viewerId = generateViewerId();
    let isCurrent = true;
    const abortController = new AbortController();
    let heartbeatTimer = null;

    async function initStream() {
      try {
        setLoading(true);
        setStreamError(null);

        const streamData = await startStreamApi(
          {
            cameraId: safeCameraId,
            rtspUrl,
            viewerId,
          },
          abortController.signal,
        );

        if (isCurrent) {
          setHlsUrl(streamData.hlsUrl);
          setLoading(false);
          setStreamError(null);

          // Ping heartbeat every 10s (idle timeout is 30s)
          heartbeatTimer = setInterval(async () => {
            try {
              const hb = await sendHeartbeatApi({
                cameraId: safeCameraId,
                viewerId,
              });
              if (!hb.active && isCurrent) {
                console.warn(
                  "Stream inactive on server during heartbeat. Reconnecting...",
                );
                initStream();
              }
            } catch (hbErr) {
              console.warn("Heartbeat ping warning:", hbErr?.message);
            }
          }, 10000);
        }
      } catch (err) {
        if (isCurrent && err.name !== "AbortError") {
          console.error("Step streaming initiation failed:", err);
          setStreamError(err.message || "تعذر بدء البث المباشر");
          setLoading(false);
        }
      }
    }

    initStream();

    const handlePageHide = () => {
      stopViewerBeacon({ cameraId: safeCameraId, viewerId });
    };

    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("beforeunload", handlePageHide);

    return () => {
      isCurrent = false;
      abortController.abort();

      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }

      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("beforeunload", handlePageHide);

      stopViewerApi({ cameraId: safeCameraId, viewerId }).catch(() => {});
    };
  }, [isMissingUrl, safeCameraId, rtspUrl, retryIndex]);

  return (
    <div
      className="w-full flex flex-col bg-[#111827] text-white overflow-hidden rounded-2xl shadow-2xl"
      dir="rtl"
    >
      {/* Modal Header */}
      <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 bg-[#1F2937] border-b border-gray-700/60 select-none">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-secondary/20 flex items-center justify-center text-secondary">
            <Video className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-sm sm:text-base text-white">
                بث مباشر: {step?.name || "متابعة الطلب"}
              </h3>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-500/20 text-red-400 border border-red-500/30">
                <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                مباشر
              </span>
            </div>
            {orderId && (
              <p className="text-xs text-gray-400">طلب رقم #{orderId}</p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق"
          className="w-8 h-8 rounded-full bg-gray-700/60 hover:bg-red-600/80 text-gray-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Video Content Area */}
      <div className="relative w-full aspect-video min-h-[260px] sm:min-h-[380px] bg-black flex items-center justify-center">
        {loading && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-black/80 text-white p-4">
            <Loader2 className="w-10 h-10 animate-spin text-secondary" />
            <span className="text-xs sm:text-sm text-gray-300 font-medium">
              جاري تجهيز البث المباشر لكاميرا {step?.name || "الطلب"}...
            </span>
          </div>
        )}

        {error && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-black/90 text-white p-6 text-center">
            <AlertCircle className="w-10 h-10 text-red-400" />
            <h4 className="text-sm sm:text-base font-semibold text-white">
              تعذر تشغيل البث المباشر
            </h4>
            <p className="text-xs sm:text-sm text-red-200 max-w-md">{error}</p>
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-secondary text-white text-xs sm:text-sm font-semibold hover:opacity-90 transition-opacity cursor-pointer mt-1 shadow-lg"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              إعادة المحاولة
            </button>
          </div>
        )}

        {hlsUrl && !error && (
          <HlsPlayer
            src={hlsUrl}
            autoPlay={true}
            muted={true}
            controls={true}
            playsInline={true}
            className="w-full h-full min-h-0"
          />
        )}
      </div>

      {/* Footer Info / Close Button */}
      <div className="px-4 py-3 bg-[#1F2937]/90 border-t border-gray-700/60 flex items-center justify-between">
        <p className="text-xs text-gray-400">
          يتم بث هذه الخطوة مباشرة من موقع تجهيز الذبيحة
        </p>
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-1.5 rounded-xl bg-gray-700 hover:bg-gray-600 text-white text-xs sm:text-sm font-semibold transition cursor-pointer"
        >
          إغلاق
        </button>
      </div>
    </div>
  );
}
