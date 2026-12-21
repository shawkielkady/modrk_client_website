import { useCallback, useEffect, useRef, useState } from "react";
import ProductCard from "../../shared components/ProductCard";
import ProductCardSkeleton from "../../shared components/skeletons/ProductCardSkeleton";
import { extractFarmLiveSource } from "../../components/streaming/CardLivePreview";
import { useDispatch, useSelector } from "react-redux";
import {
  fetchFarms,
  selectFarms,
  selectFarmsLoading,
} from "../../data/farms/farmsSlice";

const MOBILE_QUERY = "(max-width: 767px), (hover: none)";

export default function ProductsGrid() {
  const farms = useSelector(selectFarms);
  const loading = useSelector(selectFarmsLoading);
  const dispatch = useDispatch();

  const [isMobileAutoPlay, setIsMobileAutoPlay] = useState(() => {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia(MOBILE_QUERY).matches;
  });
  const [activeMobileFarmId, setActiveMobileFarmId] = useState(null);
  const cardElementsRef = useRef(new Map());

  const registerCard = useCallback((farmId, el) => {
    const key = String(farmId);
    if (el) {
      cardElementsRef.current.set(key, el);
    } else {
      cardElementsRef.current.delete(key);
    }
  }, []);

  useEffect(() => {
    dispatch(fetchFarms());
  }, [dispatch]);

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
    if (!isMobileAutoPlay || !farms.length) return;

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
        currentActiveId = null;
        setActiveMobileFarmId(null);
        return;
      }

      const topBound = 72;
      const bottomBound = Math.max(topBound + 100, window.innerHeight - 84);
      const visibleCenterY = (topBound + bottomBound) / 2;

      let bestId = null;
      let bestDistance = Infinity;

      for (const [farmId, el] of cardElementsRef.current.entries()) {
        if (!liveFarmIds.has(farmId) || !el) continue;

        const rect = el.getBoundingClientRect();
        if (rect.height <= 0) continue;

        const overlap =
          Math.min(rect.bottom, bottomBound) - Math.max(rect.top, topBound);

        if (overlap >= rect.height * 0.5) {
          const cardCenterY = rect.top + rect.height / 2;
          const distance = Math.abs(cardCenterY - visibleCenterY);
          if (distance < bestDistance) {
            bestDistance = distance;
            bestId = farmId;
          }
        }
      }

      if (bestId === null) {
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
        }, 350);
      }
    };

    const rafId = window.requestAnimationFrame(evaluateVisibleCard);
    window.addEventListener("scroll", evaluateVisibleCard, { passive: true });
    window.addEventListener("resize", evaluateVisibleCard, { passive: true });
    document.addEventListener("visibilitychange", evaluateVisibleCard);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
      window.removeEventListener("scroll", evaluateVisibleCard);
      window.removeEventListener("resize", evaluateVisibleCard);
      document.removeEventListener("visibilitychange", evaluateVisibleCard);
    };
  }, [isMobileAutoPlay, farms]);

  const effectiveActiveFarmId = isMobileAutoPlay ? activeMobileFarmId : null;

  return (
    <div className="app-container">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-8">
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
              cardRef={(el) => registerCard(farm.id, el)}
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
