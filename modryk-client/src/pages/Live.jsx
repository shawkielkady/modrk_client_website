import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { ChevronLeft, ChevronRight } from "lucide-react";
import ActionsSide from "../components/live/ActionsSide";
import ChooseSheepModel from "../components/live/models/ChooseSheepModel";
import { useModal } from "../shared components/model/ModelContext";
import {
  fetchFarms,
  fetchFarmDetails,
  clearSelectedFarm,
  selectFarms,
  selectSelectedFarm,
  selectFarmsDetailsLoading,
  selectFarmsError,
} from "../data/farms/farmsSlice";
import modrykLogo from "../../assets/modryklogo.png";
import CameraPage from "@/components/streaming/StreamComponent";

function LivePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { openModal } = useModal();
  const dispatch = useDispatch();

  const farms = useSelector(selectFarms);
  const selectedFarm = useSelector(selectSelectedFarm);
  const loading = useSelector(selectFarmsDetailsLoading);
  const error = useSelector(selectFarmsError);

  const fullscreenRef = useRef(null);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [isCssFullscreen, setIsCssFullscreen] = useState(false);
  const isFullscreen = isNativeFullscreen || isCssFullscreen;

  useEffect(() => {
    const handleFullscreenChange = () => {
      const fsEl =
        document.fullscreenElement || document.webkitFullscreenElement;
      const active = Boolean(fsEl && fsEl === fullscreenRef.current);
      setIsNativeFullscreen(active);
      if (!active) {
        try {
          screen.orientation?.unlock?.();
        } catch {
          // Ignore on unsupported browsers
        }
      }
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("webkitfullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener(
        "webkitfullscreenchange",
        handleFullscreenChange,
      );
    };
  }, []);

  const exitFullscreen = useCallback(async () => {
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      try {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (document.webkitExitFullscreen) {
          document.webkitExitFullscreen();
        }
      } catch {
        // Ignore exit errors
      }
    }
    setIsCssFullscreen(false);
    try {
      screen.orientation?.unlock?.();
    } catch {
      // Ignore on unsupported browsers
    }
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const el = fullscreenRef.current;
    if (!el) return;

    if (isFullscreen) {
      await exitFullscreen();
      return;
    }

    try {
      if (el.requestFullscreen) {
        await el.requestFullscreen();
        try {
          await screen.orientation?.lock?.("landscape");
        } catch {
          // Orientation lock not supported on all devices
        }
      } else if (el.webkitRequestFullscreen) {
        el.webkitRequestFullscreen();
      } else {
        setIsCssFullscreen(true);
      }
    } catch {
      setIsCssFullscreen(true);
    }
  }, [isFullscreen, exitFullscreen]);

  useEffect(() => {
    dispatch(fetchFarms());
  }, [dispatch]);

  useEffect(() => {
    window.scrollTo(0, 0);
    if (id) {
      dispatch(fetchFarmDetails(id));
    }
    return () => {
      dispatch(clearSelectedFarm());
    };
  }, [id, dispatch]);

  const currentFarmIndex = Array.isArray(farms)
    ? farms.findIndex((f) => String(f.id) === String(id))
    : -1;
  const hasPrevFarm = currentFarmIndex > 0;
  const hasNextFarm =
    currentFarmIndex !== -1 && currentFarmIndex < farms.length - 1;

  const handlePrevFarm = () => {
    if (!hasPrevFarm) return;
    const prevFarm = farms[currentFarmIndex - 1];
    navigate(`/live/${prevFarm.id}`, { replace: true });
  };

  const handleNextFarm = () => {
    if (!hasNextFarm) return;
    const nextFarm = farms[currentFarmIndex + 1];
    navigate(`/live/${nextFarm.id}`, { replace: true });
  };

  const isWrongFarm =
    Boolean(selectedFarm?.id) &&
    Boolean(id) &&
    String(selectedFarm.id) !== String(id);

  const handleOpenChooseSheep = async () => {
    if (isFullscreen) {
      await exitFullscreen();
    }
    openModal(ChooseSheepModel, {
      modalClassName: "bg-primary text-white max-w-[580px]",
    });
  };

  const handleBack = () => {
    if (isFullscreen) {
      exitFullscreen();
    } else {
      navigate(-1);
    }
  };

  const isLoadingFarm = loading || !selectedFarm || isWrongFarm;
  const showFarmNav = farms.length > 1 && currentFarmIndex !== -1;

  const storeBadgeNumber = showFarmNav
    ? currentFarmIndex + 1
    : selectedFarm?.farm_no;

  const renderStoreCounter = (compact = false) => {
    if (storeBadgeNumber === undefined || storeBadgeNumber === null) {
      return null;
    }

    if (compact) {
      return (
        <div className="flex items-center gap-1.5 text-white text-xs font-bold">
          <span className="text-white/90">متجر رقم</span>
          <span className="w-px h-4 bg-white/40" aria-hidden="true" />
          <span className="inline-flex items-center gap-1">
            <span className="bg-white text-[#670E0D] font-extrabold px-2 py-0.5 rounded-md text-xs tabular-nums shadow-sm">
              {storeBadgeNumber}
            </span>
            {showFarmNav && (
              <span className="text-white/80 text-xs tabular-nums">
                / {farms.length}
              </span>
            )}
          </span>
        </div>
      );
    }

    return (
      <div className="flex items-center justify-center gap-2.5 text-white w-full">
        <span className="text-xs sm:text-sm font-bold text-white/90 whitespace-nowrap">
          متجر رقم
        </span>
        <span className="w-px h-10 bg-white/45 shrink-0" aria-hidden="true" />
        <div className="flex flex-col items-center gap-1 leading-none">
          <span className="bg-white text-[#670E0D] font-extrabold px-2.5 py-1 rounded-md text-sm tabular-nums shadow-sm">
            {storeBadgeNumber}
          </span>
          {showFarmNav && (
            <span className="text-white/85 text-xs font-bold tabular-nums">
              / {farms.length}
            </span>
          )}
        </div>
      </div>
    );
  };

  if (error && (!selectedFarm || isWrongFarm) && !loading) {
    return (
      <main className="min-h-screen bg-[#123340] pt-25 flex items-center justify-center">
        <div className="flex flex-col items-center justify-center gap-4 text-white text-center px-4 max-w-md">
          <p className="text-red-300 font-bold text-lg">{error}</p>
          <button
            type="button"
            onClick={() => id && dispatch(fetchFarmDetails(id))}
            className="bg-[#126158] hover:bg-[#157469] px-6 py-2.5 rounded-xl text-white font-bold cursor-pointer transition-all"
          >
            إعادة المحاولة
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#123340] pt-20 sm:pt-24 pb-8">
      <div
        ref={fullscreenRef}
        dir="rtl"
        className={
          isCssFullscreen
            ? "fixed inset-0 z-[9999] w-screen h-screen bg-[#123340] p-3 sm:p-5 flex flex-row items-stretch gap-3 sm:gap-4 overflow-hidden"
            : isNativeFullscreen
              ? "w-screen h-screen bg-[#123340] p-3 sm:p-5 flex flex-row items-stretch gap-3 sm:gap-4 overflow-hidden"
              : "max-w-[1440px] mx-auto px-3 sm:px-6 py-3 sm:py-5 flex flex-col lg:flex-row items-stretch gap-3 sm:gap-4"
        }
      >
        {/* Mobile Portrait Header (hidden on desktop and in fullscreen) */}
        {!isFullscreen && (
          <div className="flex lg:hidden items-center justify-between gap-2">
            <ActionsSide onClick={handleBack} />
            {renderStoreCounter(true)}
            <img
              src={modrykLogo}
              alt="Modrk"
              className="w-12 sm:w-14 object-contain shrink-0"
            />
          </div>
        )}

        {/* Right Sidebar (RTL start) — always visible on desktop & fullscreen/landscape */}
        <aside
          className={`${
            isFullscreen ? "flex" : "hidden lg:flex"
          } w-[125px] sm:w-[145px] lg:w-[160px] shrink-0 flex-col justify-between items-center py-1 gap-3`}
        >
          <ActionsSide onClick={handleBack} />

          <div className="w-full flex flex-col gap-2.5">
            <button
              type="button"
              onClick={handleOpenChooseSheep}
              className="w-full bg-[#126158] hover:bg-[#157469] text-white font-bold rounded-xl py-3 px-3 text-xs sm:text-sm shadow-lg cursor-pointer transition-all active:scale-95"
            >
              اختار الاغنام
            </button>

            {showFarmNav && (
              <>
                <button
                  type="button"
                  onClick={handleNextFarm}
                  disabled={!hasNextFarm}
                  className="w-full flex items-center justify-center gap-1.5 bg-white/10 hover:bg-white/15 border border-white/10 text-white rounded-xl py-2.5 px-3 text-xs sm:text-sm font-bold cursor-pointer transition-all disabled:opacity-35 disabled:cursor-not-allowed"
                >
                  <span>المتجر التالي</span>
                  <ChevronLeft className="w-4 h-4 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={handlePrevFarm}
                  disabled={!hasPrevFarm}
                  className="w-full flex items-center justify-center gap-1.5 bg-white/10 hover:bg-white/15 border border-white/10 text-white rounded-xl py-2.5 px-3 text-xs sm:text-sm font-bold cursor-pointer transition-all disabled:opacity-35 disabled:cursor-not-allowed"
                >
                  <ChevronRight className="w-4 h-4 shrink-0" />
                  <span>المتجر السابق</span>
                </button>
              </>
            )}
          </div>

          <div className="w-full flex items-center justify-center min-h-[44px]">
            {renderStoreCounter(false)}
          </div>
        </aside>

        {/* Center Video Container */}
        <div className="flex-1 min-w-0 flex">
          <CameraPage
            farm={isWrongFarm ? null : selectedFarm}
            isFarmLoading={isLoadingFarm}
            isFullscreen={isFullscreen}
            onToggleFullscreen={toggleFullscreen}
          />
        </div>

        {/* Left Logo Column (RTL end) — always visible on desktop & fullscreen/landscape */}
        <div
          className={`${
            isFullscreen ? "flex" : "hidden lg:flex"
          } w-14 sm:w-18 lg:w-22 shrink-0 flex-col items-center justify-start pt-1`}
        >
          <img
            src={modrykLogo}
            alt="Modrk"
            className="w-14 sm:w-16 lg:w-20 object-contain"
          />
        </div>

        {/* Mobile Portrait Bottom Controls (hidden on desktop and in fullscreen) */}
        {!isFullscreen && (
          <div className="flex lg:hidden flex-col gap-2.5">
            <button
              type="button"
              onClick={handleOpenChooseSheep}
              className="w-full bg-[#126158] hover:bg-[#157469] text-white font-bold rounded-xl py-3 px-4 text-sm shadow-lg cursor-pointer transition-all active:scale-95"
            >
              اختار الاغنام
            </button>

            {showFarmNav && (
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handlePrevFarm}
                  disabled={!hasPrevFarm}
                  className="flex-1 flex items-center justify-center gap-1.5 bg-white/10 hover:bg-white/15 border border-white/10 text-white rounded-xl py-2.5 px-3 text-xs sm:text-sm font-bold cursor-pointer transition-all disabled:opacity-35 disabled:cursor-not-allowed"
                >
                  <ChevronRight className="w-4 h-4 shrink-0" />
                  <span>المتجر السابق</span>
                </button>

                <button
                  type="button"
                  onClick={handleNextFarm}
                  disabled={!hasNextFarm}
                  className="flex-1 flex items-center justify-center gap-1.5 bg-white/10 hover:bg-white/15 border border-white/10 text-white rounded-xl py-2.5 px-3 text-xs sm:text-sm font-bold cursor-pointer transition-all disabled:opacity-35 disabled:cursor-not-allowed"
                >
                  <span>المتجر التالي</span>
                  <ChevronLeft className="w-4 h-4 shrink-0" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}

export default LivePage;
