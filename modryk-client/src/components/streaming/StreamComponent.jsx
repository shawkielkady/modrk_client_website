import { useEffect, useState, useCallback, useRef } from "react";
import { useSelector } from "react-redux";
import {
  VideoOff,
  AlertCircle,
  RefreshCw,
  Camera,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { selectSelectedFarm } from "../../data/farms/farmsSlice";
import {
  startStreamApi,
  stopViewerApi,
  stopViewerBeacon,
  sendHeartbeatApi,
} from "./streamingApi";
import HlsPlayer from "./HlsPlayer";
import CircularStreamLoader from "./CircularStreamLoader";
import currencyIcon from "../../../assets/currency.png";

/**
 * Generates an alphanumeric unique viewer ID for each viewer session.
 */
function generateViewerId() {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `v_${crypto.randomUUID().replace(/-/g, "")}`;
  }
  return `v_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;
}

/**
 * Inner component managing stream initiation, viewer registration, heartbeat,
 * and automatic cleanup for a specific camera.
 * Keyed by `${farmId}-${cameraId}-${rtspUrl}` to guarantee complete teardown when regions/cameras switch.
 */
function ActiveCameraStream({
  farmId,
  cameraId,
  rtspUrl,
  isFullscreen = false,
  onStreamStatusChange,
}) {
  const [hlsUrl, setHlsUrl] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [retryIndex, setRetryIndex] = useState(0);

  const onStreamStatusChangeRef = useRef(onStreamStatusChange);
  useEffect(() => {
    onStreamStatusChangeRef.current = onStreamStatusChange;
  }, [onStreamStatusChange]);

  const handleHlsLoadState = useCallback((state) => {
    onStreamStatusChangeRef.current?.(state);
  }, []);

  const handleRetry = useCallback(() => {
    setError(null);
    setHlsUrl(null);
    setLoading(true);
    onStreamStatusChangeRef.current?.({
      loading: true,
      progress: 35,
      error: null,
    });
    setRetryIndex((prev) => prev + 1);
  }, []);

  useEffect(() => {
    // Generate a unique viewer ID per mount effect execution.
    // Guarantees zero ID collision even under React StrictMode double-mounting.
    const viewerId = generateViewerId();
    let isCurrent = true;
    const abortController = new AbortController();
    let heartbeatTimer = null;

    onStreamStatusChangeRef.current?.({
      loading: true,
      progress: 35,
      error: null,
    });

    async function initStream() {
      try {
        const streamData = await startStreamApi(
          { farmId, cameraId, rtspUrl, viewerId },
          abortController.signal,
        );

        if (isCurrent) {
          onStreamStatusChangeRef.current?.({
            loading: true,
            progress: 50,
            error: null,
          });
          setHlsUrl(streamData.hlsUrl);
          setLoading(false);
          setError(null);

          // Periodic heartbeat: ping server every 10s (server idle timeout is 30s)
          heartbeatTimer = setInterval(async () => {
            try {
              const hb = await sendHeartbeatApi({ cameraId, viewerId });
              // If server reports stream is no longer active (e.g. server restarted)
              if (!hb.active && isCurrent) {
                console.warn(
                  "Stream inactive on server during heartbeat. Reconnecting...",
                );
                initStream();
              }
            } catch (hbErr) {
              console.warn("Heartbeat ping warning:", hbErr.message);
            }
          }, 10000);
        }
      } catch (err) {
        if (isCurrent && err.name !== "AbortError") {
          console.error("Camera streaming initiation failed:", err);
          const message = err.message || "تعذر بدء البث المباشر للكاميرا";
          setError(message);
          setLoading(false);
          onStreamStatusChangeRef.current?.({
            loading: false,
            progress: 0,
            error: message,
          });
        }
      }
    }

    initStream();

    // Browser tab close / unload handler (best effort using sendBeacon)
    const handlePageHide = () => {
      stopViewerBeacon({ cameraId, viewerId });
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

      // Unregister only this viewer on component unmount / camera change
      stopViewerApi({ cameraId, viewerId }).catch(() => {});
    };
  }, [farmId, cameraId, rtspUrl, retryIndex]);

  if (loading) {
    // Unified loader is rendered by CameraPage
    return null;
  }

  if (error) {
    return (
      <div className="relative w-full h-full min-h-[280px] sm:min-h-[400px] flex flex-col items-center justify-center gap-3 bg-black/95 text-white p-6 text-center">
        <AlertCircle className="w-10 h-10 text-red-400" />
        <h4 className="text-base font-semibold text-white">
          فشل بدء البث المباشر
        </h4>
        <p className="text-xs sm:text-sm text-red-200 max-w-md">{error}</p>
        <button
          type="button"
          onClick={handleRetry}
          className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-primary text-white text-xs sm:text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer mt-1 shadow-lg"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          إعادة المحاولة
        </button>
      </div>
    );
  }

  if (hlsUrl) {
    return (
      <HlsPlayer
        key={hlsUrl}
        src={hlsUrl}
        controls={false}
        isFullscreen={isFullscreen}
        hideInternalLoader={true}
        onLoadStateChange={handleHlsLoadState}
      />
    );
  }

  return null;
}

/**
 * CameraPage / StreamComponent
 * Renders the rounded black live video frame matching the Live page design:
 * - Top overlay info bar (farm color dot, name, type, age, weight, price, camera switcher, live badge, fullscreen toggle)
 * - Single unified circular percentage loader synchronized with real farm + API + HLS playback state
 */
function CameraPage({
  farm: propFarm,
  isFarmLoading = false,
  isFullscreen = false,
  onToggleFullscreen,
}) {
  const storeFarm = useSelector(selectSelectedFarm);
  const currentFarm = propFarm !== undefined ? propFarm : storeFarm;

  // Extract all valid cameras from live_urls dynamically
  const cameras = Array.isArray(currentFarm?.live_urls)
    ? currentFarm.live_urls.filter(
        (cam) =>
          cam &&
          cam.id !== undefined &&
          cam.id !== null &&
          String(cam.id).trim() !== "" &&
          (!import.meta.env.DEV ||
            (typeof cam.url === "string" &&
              cam.url.trim().startsWith("rtsp://"))),
      )
    : [];

  const [selectedCameraId, setSelectedCameraId] = useState(null);

  // Determine active camera: user-selected or first available
  const activeCamera =
    cameras.find((c) => String(c.id) === String(selectedCameraId)) ||
    cameras[0] ||
    null;

  const hasValidCamera = Boolean(activeCamera);
  const activeStreamKey =
    !isFarmLoading && hasValidCamera
      ? `${currentFarm.id}-${activeCamera.id}-${activeCamera.url}`
      : "idle";

  const [streamStatusState, setStreamStatusState] = useState({
    key: activeStreamKey,
    loading: true,
    progress: 35,
    error: null,
  });

  const handleStreamStatusChange = useCallback(
    (nextState) => {
      setStreamStatusState((prev) => {
        const base =
          prev.key === activeStreamKey
            ? prev
            : { key: activeStreamKey, loading: true, progress: 35, error: null };
        return {
          ...base,
          ...nextState,
          key: activeStreamKey,
        };
      });
    },
    [activeStreamKey],
  );

  const effectiveStatus =
    streamStatusState.key === activeStreamKey
      ? streamStatusState
      : { key: activeStreamKey, loading: true, progress: 35, error: null };

  let isStreamLoading = false;
  let milestone = 0;
  let softCeiling = 0;

  if (isFarmLoading) {
    isStreamLoading = true;
    milestone = 15;
    softCeiling = 28;
  } else if (hasValidCamera) {
    isStreamLoading = effectiveStatus.loading && !effectiveStatus.error;
    milestone = effectiveStatus.progress;
    softCeiling = Math.min(96, Math.max(effectiveStatus.progress + 12, 48));
  }

  const progressKey = isFarmLoading ? "farm-loading" : activeStreamKey;
  const [progressState, setProgressState] = useState({
    key: progressKey,
    value: milestone,
  });

  const displayProgress =
    progressState.key === progressKey
      ? Math.max(progressState.value, milestone)
      : milestone;

  useEffect(() => {
    if (!isStreamLoading) return;

    const timer = setInterval(() => {
      setProgressState((prev) => {
        const current =
          prev.key === progressKey
            ? Math.max(prev.value, milestone)
            : milestone;
        if (current >= softCeiling) {
          return prev.key === progressKey && prev.value === current
            ? prev
            : { key: progressKey, value: current };
        }
        return { key: progressKey, value: Math.min(softCeiling, current + 1) };
      });
    }, 180);

    return () => clearInterval(timer);
  }, [isStreamLoading, progressKey, milestone, softCeiling]);

  const hasWeightRange =
    currentFarm?.farm_weight_from !== undefined &&
    currentFarm?.farm_weight_from !== null &&
    currentFarm?.farm_weight_to !== undefined &&
    currentFarm?.farm_weight_to !== null;

  const hasPrice =
    currentFarm?.average_price !== undefined &&
    currentFarm?.average_price !== null &&
    !Number.isNaN(Number(currentFarm.average_price));

  const metadataItems = [];
  if (currentFarm?.name) {
    metadataItems.push({ key: "name", content: currentFarm.name });
  }
  if (currentFarm?.farm_type) {
    metadataItems.push({ key: "type", content: currentFarm.farm_type });
  }
  if (currentFarm?.age) {
    metadataItems.push({ key: "age", content: currentFarm.age });
  }
  if (hasWeightRange) {
    metadataItems.push({
      key: "weight",
      content: `${currentFarm.farm_weight_from} - ${currentFarm.farm_weight_to} كيلو`,
    });
  }
  if (hasPrice) {
    metadataItems.push({
      key: "price",
      content: (
        <span className="inline-flex items-center gap-1">
          <span>{Math.round(Number(currentFarm.average_price))}</span>
          <img
            src={currencyIcon}
            alt="ريال"
            className="h-3.5 w-3.5 inline-block object-contain"
          />
        </span>
      ),
    });
  }

  return (
    <div
      className={`relative flex-1 w-full rounded-2xl sm:rounded-3xl bg-black border border-white/10 shadow-2xl overflow-hidden flex flex-col ${
        isFullscreen ? "h-full min-h-0" : "min-h-[300px] sm:min-h-[440px] lg:min-h-[540px]"
      }`}
    >
      {/* Top Overlay Info Bar */}
      <div className="bg-[#123340]/85 backdrop-blur-md px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2 z-20 shrink-0 border-b border-white/10">
        {/* RTL Start: Farm color badge + pipe-separated metadata */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 overflow-x-auto no-scrollbar">
          {currentFarm && (
            <span
              className="w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 border-white shrink-0 shadow-sm"
              style={{ backgroundColor: currentFarm.color || "#670E0D" }}
              aria-hidden="true"
            />
          )}

          {metadataItems.length > 0 ? (
            <div className="flex items-center gap-2 sm:gap-2.5 text-white text-xs sm:text-sm font-bold whitespace-nowrap">
              {metadataItems.map((item, idx) => (
                <span key={item.key} className="inline-flex items-center gap-2 sm:gap-2.5">
                  {idx > 0 && (
                    <span className="text-white/35 font-normal">|</span>
                  )}
                  <span>{item.content}</span>
                </span>
              ))}
            </div>
          ) : (
            <span className="text-white/60 text-xs sm:text-sm font-medium whitespace-nowrap">
              {isFarmLoading ? "جاري تحميل بيانات المتجر..." : "البث المباشر"}
            </span>
          )}
        </div>

        {/* RTL End: Multi-camera tabs + Live pill badge + Fullscreen toggle */}
        <div className="flex items-center gap-2 shrink-0">
          {cameras.length > 1 && !isFarmLoading && (
            <div className="hidden sm:flex items-center gap-1 bg-black/40 p-1 rounded-xl border border-white/10">
              {cameras.map((cam, idx) => {
                const isSelected = String(cam.id) === String(activeCamera.id);
                return (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => setSelectedCameraId(cam.id)}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                      isSelected
                        ? "bg-[#126158] text-white shadow-sm"
                        : "text-gray-300 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <Camera className="w-3 h-3" />
                    <span>{cam.name || `كاميرا ${idx + 1}`}</span>
                  </button>
                );
              })}
            </div>
          )}

          <span className="bg-[#670E0D] text-white text-[11px] sm:text-xs font-bold px-2.5 sm:px-3 py-1 rounded-full inline-flex items-center gap-1.5 shadow-sm whitespace-nowrap">
            <span>مباشر</span>
            <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
          </span>

          {onToggleFullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              aria-label={isFullscreen ? "تصغير البث" : "تكبير البث"}
              title={isFullscreen ? "تصغير البث" : "تكبير البث"}
              className="flex items-center justify-center w-8 h-8 rounded-lg bg-white/10 hover:bg-[#126158] text-white border border-white/15 transition-all cursor-pointer"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Mobile multi-camera switcher (shown below top bar when >1 camera) */}
      {cameras.length > 1 && !isFarmLoading && (
        <div className="flex sm:hidden items-center gap-1.5 px-3 py-1.5 bg-black/60 border-b border-white/10 overflow-x-auto no-scrollbar z-20 shrink-0">
          {cameras.map((cam, idx) => {
            const isSelected = String(cam.id) === String(activeCamera.id);
            return (
              <button
                key={cam.id}
                type="button"
                onClick={() => setSelectedCameraId(cam.id)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer shrink-0 ${
                  isSelected
                    ? "bg-[#126158] text-white shadow-sm"
                    : "bg-white/10 text-gray-300 hover:bg-white/20 hover:text-white"
                }`}
              >
                <Camera className="w-3 h-3" />
                <span>{cam.name || `كاميرا ${idx + 1}`}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Main Video Stage */}
      <div className="relative flex-1 min-h-0 flex items-center justify-center bg-black overflow-hidden">
        {!isFarmLoading && !hasValidCamera && (
          <div className="flex flex-col items-center justify-center p-6 text-center gap-2">
            <VideoOff className="w-12 h-12 text-gray-500 mb-1" />
            <h3 className="text-white text-base sm:text-lg font-semibold">
              لا يتوفر بث مباشر لهذه المنطقة حالياً
            </h3>
            <p className="text-gray-400 text-xs sm:text-sm max-w-sm">
              لم يتم ربط كاميرا بث نشطة أو قد تكون الكاميرا غير متاحة في الوقت
              الحالي.
            </p>
          </div>
        )}

        {!isFarmLoading && hasValidCamera && (
          <ActiveCameraStream
            key={activeStreamKey}
            farmId={currentFarm.id}
            cameraId={activeCamera.id}
            rtspUrl={activeCamera.url}
            isFullscreen={isFullscreen}
            onStreamStatusChange={handleStreamStatusChange}
          />
        )}

        {isStreamLoading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/75 pointer-events-none">
            <CircularStreamLoader progress={displayProgress} />
          </div>
        )}
      </div>
    </div>
  );
}

export default CameraPage;
