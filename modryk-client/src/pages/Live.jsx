import { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { ChevronLeft, ChevronRight } from "lucide-react";
import ActionsSide from "../components/live/ActionsSide";
// import LiveSide from "../components/live/LiveSide";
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

  const handleOpenChooseSheep = () => {
    openModal(ChooseSheepModel, {
      modalClassName: "bg-primary text-white max-w-[580px]",
    });
  };

  const isLoadingFarm = loading || !selectedFarm || isWrongFarm;
  const showFarmNav = farms.length > 1 && currentFarmIndex !== -1;

  if (error && (!selectedFarm || isWrongFarm) && !loading) {
    return (
      <main className="min-h-screen bg-black pt-25 flex items-center justify-center">
        <div className="flex flex-col items-center justify-center gap-4 text-white text-center px-4 max-w-md">
          <p className="text-red-400 font-bold text-lg">{error}</p>
          <button
            type="button"
            onClick={() => id && dispatch(fetchFarmDetails(id))}
            className="btn btn-primary px-6 py-2 rounded-xl text-white cursor-pointer"
          >
            إعادة المحاولة
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-black pt-25">
      <div className="grid grid-cols-2 lg:grid-cols-12 gap-4 lg:gap-6 px-4 sm:px-6 py-6 lg:py-10 bg-black">
        <ActionsSide />
        <div
          className="col-span-1 lg:col-span-2 lg:col-start-11 lg:row-start-1
                    self-start justify-self-end lg:justify-self-center"
        >
          <img
            src={modrykLogo}
            alt="Logo"
            className="w-14 sm:w-20 lg:w-28 object-contain"
          />
        </div>
        <CameraPage
          farm={isWrongFarm ? null : selectedFarm}
          isFarmLoading={isLoadingFarm}
          onPrevFarm={handlePrevFarm}
          onNextFarm={handleNextFarm}
          hasPrevFarm={hasPrevFarm}
          hasNextFarm={hasNextFarm}
          showFarmNav={showFarmNav}
          currentFarmIndex={currentFarmIndex}
          totalFarms={farms.length}
          onChooseSheep={handleOpenChooseSheep}
        />
        {showFarmNav && (
          <div className="col-span-2 lg:col-span-8 lg:col-start-3 flex items-center justify-between gap-3 bg-white/5 border border-white/10 rounded-2xl px-3 sm:px-4 py-2.5 text-white">
            <button
              type="button"
              onClick={handlePrevFarm}
              disabled={!hasPrevFarm}
              className="flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-primary text-white text-xs sm:text-sm font-bold transition-all cursor-pointer hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronRight className="w-4 h-4" />
              <span>السابق</span>
            </button>

            <div className="flex flex-col items-center text-center min-w-0">
              <span className="text-xs sm:text-sm font-bold text-white truncate max-w-[160px] sm:max-w-xs">
                {selectedFarm?.name}
              </span>
              <span className="text-[11px] text-gray-400">
                {currentFarmIndex + 1} / {farms.length}
              </span>
            </div>

            <button
              type="button"
              onClick={handleNextFarm}
              disabled={!hasNextFarm}
              className="flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-primary text-white text-xs sm:text-sm font-bold transition-all cursor-pointer hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span>التالي</span>
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        )}
        <button
          onClick={handleOpenChooseSheep}
          type="button"
          className="btn btn-primary col-span-2 lg:col-start-1 lg:row-start-2 lg:self-end w-full text-sm xl:text-base cursor-pointer hover:opacity-90 transition-all"
        >
          اختر الاغنام
        </button>
      </div>
    </main>
  );
}

export default LivePage;
