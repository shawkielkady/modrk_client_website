import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { AlertCircle, Loader2, Trash2 } from "lucide-react";
import {
  clearActiveCart,
  clearCartError,
  selectClearingCart,
  selectClearingCartError,
} from "../../../data/cart/cartSlice";
import { useToast } from "../../../shared components/toast";

export default function ClearCartModal({ onClose }) {
  const dispatch = useDispatch();
  const loading = useSelector(selectClearingCart);
  const reduxError = useSelector(selectClearingCartError);
  const [localError, setLocalError] = useState(null);
  const { showSuccess, showError } = useToast();

  useEffect(() => {
    dispatch(clearCartError());
    return () => {
      dispatch(clearCartError());
    };
  }, [dispatch]);

  const handleConfirmClear = async () => {
    if (loading) return;

    setLocalError(null);
    dispatch(clearCartError());

    try {
      await dispatch(clearActiveCart()).unwrap();
      showSuccess("تم إزالة محتويات السلة بنجاح");
      onClose?.();
    } catch (err) {
      const message =
        typeof err === "string" ? err : err?.message || "فشل تفريغ السلة";
      setLocalError(message);
      showError(message);
    }
  };

  const errorMessage = localError || reduxError;

  return (
    <div className="w-full bg-white text-right overflow-hidden" dir="rtl">
      <div className="bg-primary text-white py-4 px-6 flex items-center justify-center gap-2">
        <Trash2 className="w-5 h-5" />
        <h2 className="text-lg sm:text-xl font-extrabold m-0">
          تأكيد إزالة السلة
        </h2>
      </div>

      <div className="p-6 text-center space-y-5">
        <p className="font-bold text-base sm:text-lg text-primary leading-relaxed">
          هل أنت متأكد من رغبتك في إزالة جميع محتويات السلة؟
        </p>

        {errorMessage && (
          <div
            role="alert"
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs sm:text-sm font-bold text-red-600 text-right"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="flex items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={handleConfirmClear}
            disabled={loading}
            className="flex-1 bg-secondary hover:opacity-90 text-white font-bold py-2.5 px-5 rounded-xl cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed transition-all"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>جاري الإزالة...</span>
              </>
            ) : (
              "نعم، إزالة السلة"
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="flex-1 bg-[#D9D9D9] hover:bg-[#c9c9c9] text-primary font-bold py-2.5 px-5 rounded-xl cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-all"
          >
            إلغاء
          </button>
        </div>
      </div>
    </div>
  );
}

