import { useEffect, useRef, useState } from "react";
import ProductCard from "../../shared components/ProductCard";
import ProductCardSkeleton from "../../shared components/skeletons/ProductCardSkeleton";
import { extractFarmLiveSource } from "../../components/streaming/CardLivePreview";
import { useDispatch, useSelector } from "react-redux";
import {
  fetchFarms,
  selectFarms,
  selectFarmsHasLoaded,
  selectFarmsLoading,
} from "../../data/farms/farmsSlice";

const MOBILE_QUERY = "(max-width: 1023px), (hover: none), (pointer: coarse)";

export default function ProductsGrid() {
  const farms = useSelector(selectFarms);
  const loading = useSelector(selectFarmsLoading);
  const hasLoaded = useSelector(selectFarmsHasLoaded);
  const dispatch = useDispatch();

  const [isMobileAutoPlay, setIsMobileAutoPlay] = useState(() => {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia(MOBILE_QUERY).matches;
  });
  const [activeMobileFarmId, setActiveMobileFarmId] = useState(null);
  const gridRef = useRef(null);

  useEffect(() => {
    if (!hasLoaded && !loading) {
      dispatch(fetchFarms());
    }
  }, [dispatch, hasLoaded, loading]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;

    const mediaQuery = window.matchMedia(MOBILE_QUERY);
    const handleChange = (event) => {
      setIsMobileAutoPlay(event.matches);
    };

    mediaQuery.addEventListener("change", handleChange);
    return () => {
      mediaQuery.removeEventListener("change", handleChange);
    };
  }, []);

  useEffect(() => {
    if (!isMobileAutoPlay || loading || !farms.length) return;
    const gridEl = gridRef.current;
    if (!gridEl) return;

    const liveFarmIds = new Set(
      farms
        .filter((farm) => Boolean(extractFarmLiveSource(farm)))
        .map((farm) => String(farm.id)),
    );

    if (liveFarmIds.size === 0) return;

    let debounceTimer = null;
    let pendingId = null;
    let currentActiveId = null;

    const evaluateVisibleCard = () => {
      if (document.visibilityState === "hidden") {
        if (debounceTimer) {
          clearTimeout(debounceTimer);
          debounceTimer = null;
        }
        pendingId = null;
        if (currentActiveId !== null) {
          currentActiveId = null;
          setActiveMobileFarmId(null);
        }
        return;
      }

      const topBound = 64;
      const bottomBound = Math.max(topBound + 120, window.innerHeight - 84);
      const visibleCenterY = (topBound + bottomBound) / 2;

      const cardNodes = gridEl.querySelectorAll("[data-farm-id]");
      let bestId = null;
      let bestDistance = Infinity;

      cardNodes.forEach((el) => {
        const farmId = el.getAttribute("data-farm-id");
        if (!farmId || !liveFarmIds.has(farmId)) return;

        const rect = el.getBoundingClientRect();
        if (rect.height <= 0) return;

        const overlap =
          Math.min(rect.bottom, bottomBound) - Math.max(rect.top, topBound);

        if (overlap >= rect.height * 0.4) {
          const cardCenterY = rect.top + rect.height / 2;
          const distance = Math.abs(cardCenterY - visibleCenterY);
          if (distance < bestDistance) {
            bestDistance = distance;
            bestId = farmId;
          }
        }
      });

      // Immediately stop previous card when scrolling away so it freezes on its last frame
      if (currentActiveId !== null && bestId !== currentActiveId) {
        currentActiveId = null;
        setActiveMobileFarmId(null);
      }

      if (bestId === null) {
        if (debounceTimer) {
          clearTimeout(debounceTimer);
          debounceTimer = null;
        }
        pendingId = null;
        return;
      }

      if (bestId === currentActiveId) {
        if (debounceTimer) {
          clearTimeout(debounceTimer);
          debounceTimer = null;
        }
        pendingId = bestId;
        return;
      }

      if (bestId !== pendingId) {
        if (debounceTimer) {
          clearTimeout(debounceTimer);
        }
        pendingId = bestId;
        debounceTimer = setTimeout(() => {
          currentActiveId = bestId;
          setActiveMobileFarmId(bestId);
          debounceTimer = null;
        }, 250);
      }
    };

    const observer =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(evaluateVisibleCard, {
            threshold: [0, 0.25, 0.5, 0.75, 1],
          })
        : null;

    if (observer) {
      gridEl.querySelectorAll("[data-farm-id]").forEach((el) => {
        observer.observe(el);
      });
    }

    const rafId = window.requestAnimationFrame(evaluateVisibleCard);
    window.addEventListener("scroll", evaluateVisibleCard, { passive: true });
    document.addEventListener("scroll", evaluateVisibleCard, {
      passive: true,
      capture: true,
    });
    window.addEventListener("resize", evaluateVisibleCard, { passive: true });
    window.addEventListener("touchend", evaluateVisibleCard, { passive: true });
    document.addEventListener("visibilitychange", evaluateVisibleCard);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
      if (observer) {
        observer.disconnect();
      }
      window.removeEventListener("scroll", evaluateVisibleCard);
      document.removeEventListener("scroll", evaluateVisibleCard, {
        capture: true,
      });
      window.removeEventListener("resize", evaluateVisibleCard);
      window.removeEventListener("touchend", evaluateVisibleCard);
      document.removeEventListener("visibilitychange", evaluateVisibleCard);
    };
  }, [isMobileAutoPlay, loading, farms]);

  const effectiveActiveFarmId = isMobileAutoPlay ? activeMobileFarmId : null;

  return (
    <div className="app-container">
      <div
        ref={gridRef}
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-8"
      >
        {loading ? (
          Array.from({ length: 6 }).map((_, index) => (
            <ProductCardSkeleton key={index} />
          ))
        ) : farms.length > 0 ? (
          farms.map((farm) => (
            <ProductCard
              key={farm.id}
              farm={farm}
              isAutoPlayActive={
                effectiveActiveFarmId !== null &&
                String(effectiveActiveFarmId) === String(farm.id)
              }
              disableHover={isMobileAutoPlay}
            />
          ))
        ) : (
          <div className="col-span-full py-12 text-center text-gray-500 font-bold">
            لا توجد متاجر متاحة حالياً
          </div>
        )}
      </div>
    </div>
  );
}
