import { useDispatch, useSelector } from "react-redux";
import {
  applyCachedFarms,
  fetchFarms,
  getFarmsCacheKey,
  selectFarmsCache,
  selectSelectedBreedId,
  setSelectedBreedId,
} from "../data/farms/farmsSlice";
import allStores from "../../assets/allstores.png";

export default function CategoryCard({
  category,
  isAll = false,
  isSelected = false,
}) {
  const dispatch = useDispatch();
  const selectedBreedId = useSelector(selectSelectedBreedId);
  const farmsCache = useSelector(selectFarmsCache);

  const handleClick = () => {
    const targetBreedId = isAll ? null : category?.id;
    if (!isAll && !targetBreedId) return;

    if (
      (selectedBreedId ?? null) === (targetBreedId ?? null) &&
      String(selectedBreedId ?? "") === String(targetBreedId ?? "")
    ) {
      return;
    }

    dispatch(setSelectedBreedId(targetBreedId));

    const filterParams = targetBreedId ? { farmTypeId: targetBreedId } : {};
    const cacheKey = getFarmsCacheKey(filterParams);

    if (farmsCache && farmsCache[cacheKey]) {
      dispatch(applyCachedFarms(cacheKey));
    } else {
      dispatch(
        fetchFarms(targetBreedId ? { farmTypeId: targetBreedId } : { force: true }),
      );
    }
  };

  return (
    <div
      onClick={handleClick}
      className={`shrink-0 w-[130px] flex flex-col items-center gap-2 cursor-pointer p-2 rounded-2xl transition-all duration-200 ${
        isSelected
          ? "bg-primary/10 ring-2 ring-primary/80 shadow-md scale-[1.03] border-primary"
          : "opacity-85 hover:opacity-100 hover:bg-black/5"
      }`}
    >
      <div
        className={`cat-card w-full h-[110px] rounded-xl bg-[#ddd] overflow-hidden shadow-md transition-all ${
          isSelected ? "border-2 border-secondary" : ""
        }`}
      >
        <img
          src={isAll ? allStores : category.image}
          alt=""
          className="w-full h-full object-cover"
        />
      </div>
      <p
        className={`text-md font-bold transition-colors ${
          isSelected ? "text-secondary" : "text-primary-dark"
        }`}
      >
        {isAll ? "كل المتاجر" : category.name}
      </p>
      {isSelected && <span className="w-8 h-1 rounded-full bg-secondary" />}
    </div>
  );
}
