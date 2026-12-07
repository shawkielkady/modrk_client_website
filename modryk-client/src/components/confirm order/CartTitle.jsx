import { Trash } from "lucide-react";
import { useModal } from "../../shared components/model/ModelContext";
import ClearCartModal from "./models/ClearCartModal";

function CartTitle() {
  const { openModal } = useModal();

  const handleOpenClearCartModal = () => {
    openModal(ClearCartModal, {
      modalClassName: "max-w-[420px] rounded-2xl p-0 overflow-hidden",
    });
  };

  return (
    <div className="px-2 py-3 text-white flex items-center pt-18 justify-center flex-row text-center bg-primary-light">
      <p className="font-bold text-md md:text-2xl grow-8 px-16"> تأكيد الطلب </p>
      <button
        type="button"
        onClick={handleOpenClearCartModal}
        aria-label="إزالة السلة"
        className="grow-1 flex items-center justify-center cursor-pointer"
      >
        <Trash className="cursor-pointer hover:text-red-400 transition-colors" />
      </button>
    </div>
  );
}

export default CartTitle;
