import { useCallback, useEffect, useRef, useState } from "react";
import {
  sendHeartbeatApi,
  startStreamApi,
  stopViewerApi,
  stopViewerBeacon,
} from "./streamingApi";
import HlsPlayer from "./HlsPlayer";

function generateViewerId() {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `v_${crypto.randomUUID().replace(/-/g, "")}`;
  }
  return `v_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;
}

// eslint-disable-next-line react-refresh/only-export-components
export function extractFarmLiveSource(farm) {
  if (!farm) return null;

  if (Array.isArray(farm.live_urls) && farm.live_urls.length > 0) {
    for (const entry of farm.live_urls) {
      if (typeof entry === "string") {
        const trimmed = entry.trim();
        if (!trimmed || trimmed === "null") continue;
        if (trimmed.startsWith("http") && trimmed.includes(".m3u8")) {
          return { directHlsUrl: trimmed };
        }
        if (trimmed.startsWith("rtsp://")) {
          return { cameraId: `farm_${farm.id}`, rtspUrl: trimmed };
        }
        continue;
      }

      if (entry && typeof entry === "object") {
        const rawUrl = typeof entry.url === "string" ? entry.url.trim() : "";
        if (rawUrl && rawUrl !== "null") {
          if (rawUrl.startsWith("http") && rawUrl.includes(".m3u8")) {
            return { directHlsUrl: rawUrl };
          }
        }

        const hasId =
          entry.id !== undefined &&
          entry.id !== null &&
          String(entry.id).trim() !== "";

        if (
          hasId &&
          (!import.meta.env.DEV || (rawUrl && rawUrl.startsWith("rtsp://")))
        ) {
          return {
            cameraId: String(entry.id),
            rtspUrl: rawUrl || undefined,
          };
        }
      }
    }
  }

  if (typeof farm.live_url === "string") {
    const trimmed = farm.live_url.trim();
    if (trimmed && trimmed !== "null") {
      if (trimmed.startsWith("http") && trimmed.includes(".m3u8")) {
        return { directHlsUrl: trimmed };
      }
      if (trimmed.startsWith("rtsp://")) {
        return { cameraId: `farm_${farm.id}`, rtspUrl: trimmed };
      }
    }
  }

  return null;
}

export default function CardLivePreview({
  farmId,
  cameraId,
  rtspUrl,
  directHlsUrl,
  onStatusChange,
}) {
  const [hlsUrl, setHlsUrl] = useState(null);
  const onStatusChangeRef = useRef(onStatusChange);

  useEffect(() => {
    onStatusChangeRef.current = onStatusChange;
  }, [onStatusChange]);

  const handleHlsLoadState = useCallback((state) => {
    if (state.error) {
      onStatusChangeRef.current?.({ ready: false, error: true });
    } else {
      onStatusChangeRef.current?.({ ready: !state.loading, error: false });
    }
  }, []);

  useEffect(() => {
    if (directHlsUrl) return;
    if (!cameraId) return;

    const viewerId = generateViewerId();
    let isCurrent = true;
    const abortController = new AbortController();
    let heartbeatTimer = null;

    async function initStream() {
      try {
        const streamData = await startStreamApi(
          { farmId, cameraId, rtspUrl, viewerId },
          abortController.signal,
        );

        if (isCurrent) {
          setHlsUrl(streamData.hlsUrl);

          heartbeatTimer = setInterval(async () => {
            try {
              const hb = await sendHeartbeatApi({ cameraId, viewerId });
              if (!hb.active && isCurrent) {
                initStream();
              }
            } catch {
              // Ignore transient heartbeat errors during hover preview
            }
          }, 10000);
        }
      } catch (err) {
        if (isCurrent && err.name !== "AbortError") {
          onStatusChangeRef.current?.({ ready: false, error: true });
        }
      }
    }

    initStream();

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

      stopViewerApi({ cameraId, viewerId }).catch(() => {});
    };
  }, [farmId, cameraId, rtspUrl, directHlsUrl]);

  const activeHlsUrl = directHlsUrl || hlsUrl;

  if (!activeHlsUrl) {
    return null;
  }

  return (
    <HlsPlayer
      key={activeHlsUrl}
      src={activeHlsUrl}
      controls={false}
      autoPlay={true}
      muted={true}
      playsInline={true}
      compact={true}
      hideInternalLoader={true}
      hideErrorOverlay={true}
      videoClassName="w-full h-full object-cover"
      onLoadStateChange={handleHlsLoadState}
    />
  );
}

