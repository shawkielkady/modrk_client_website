import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { useModal } from "../../shared components/model/ModelContext";
import { useToast } from "../../shared components/toast";
import {
  fetchCart,
  selectCartSubmitting,
  selectSubmitCartDataWrapper,
  submitCheckout,
  updateSubmitCartData,
} from "../../data/cart/cartSlice";
import ordersApi from "../../data/orders/ordersApi";
import validateCheckoutData from "../../data/cart/orderValidation";
import OrderSuccessModal from "./models/OrderSuccessModal";
import { AlertCircle, Loader2 } from "lucide-react";

const PAYMENT_POLL_INTERVAL_MS = 1000;
const ORDER_CHECK_EVERY_TICKS = 3;
const PAYMENT_POLL_MAX_DURATION_MS = 10 * 60 * 1000;

function isOrderPaid(order) {
  if (!order) return false;
  if (
    order.is_paid === true ||
    order.is_paid === 1 ||
    order.is_paid === "1" ||
    Boolean(order.paid)
  ) {
    return true;
  }
  const status = String(order.payment_status || "").toLowerCase();
  return ["paid", "completed", "success", "1", "true"].includes(status);
}

function OrderSNotes() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { openModal } = useModal();
  const { showSuccess } = useToast();
  const submitCartDataWrapper = useSelector(selectSubmitCartDataWrapper);
  const isSubmitting = useSelector(selectCartSubmitting);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [isWaitingPayment, setIsWaitingPayment] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  const pollTimerRef = useRef(null);
  const paymentWindowRef = useRef(null);
  const isCheckingRef = useRef(false);
  const focusHandlerRef = useRef(null);
  const visibilityHandlerRef = useRef(null);

  const notes = submitCartDataWrapper?.notes ?? "";

  const stopPaymentWatch = useCallback(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (focusHandlerRef.current) {
      window.removeEventListener("focus", focusHandlerRef.current);
      focusHandlerRef.current = null;
    }
    if (visibilityHandlerRef.current) {
      document.removeEventListener(
        "visibilitychange",
        visibilityHandlerRef.current,
      );
      visibilityHandlerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopPaymentWatch();
    };
  }, [stopPaymentWatch]);

  const startPaymentWatch = (orderId, paymentWindow) => {
    stopPaymentWatch();
    paymentWindowRef.current = paymentWindow;
    setIsWaitingPayment(true);
    const startedAt = Date.now();
    let tickCount = 0;

    const completePaymentSuccess = (redirectPopup = false) => {
      stopPaymentWatch();
      const popup = paymentWindowRef.current;
      paymentWindowRef.current = null;
      if (popup) {
        if (redirectPopup) {
          try {
            popup.location.replace(`${window.location.origin}/orders`);
          } catch {
            try {
              popup.close();
            } catch {
              // Browser may block closing cross-origin tab
            }
          }
        } else {
          try {
            popup.close();
          } catch {
            // Browser may block closing cross-origin tab
          }
        }
      }
      setIsWaitingPayment(false);
      dispatch(fetchCart());
      showSuccess("تم إكمال الدفع بنجاح");
      navigate("/orders", { replace: true });
    };

    const checkPaymentStatus = async (forceOrderCheck = false) => {
      if (Date.now() - startedAt > PAYMENT_POLL_MAX_DURATION_MS) {
        stopPaymentWatch();
        setIsWaitingPayment(false);
        return;
      }

      const popup = paymentWindowRef.current;

      // 1. Same-origin popup URL detection (handles /payments/success directly on production)
      if (popup && !popup.closed) {
        try {
          const popupPath = popup.location?.pathname || "";
          if (popupPath.includes("/payments/success")) {
            completePaymentSuccess(true);
            return;
          }
        } catch {
          // Cross-origin while user is on payment gateway; ignore safely
        }
      }

      // 2. Periodically check backend order payment status
      tickCount += 1;
      const shouldCheckOrder =
        Boolean(orderId) &&
        (forceOrderCheck || tickCount % ORDER_CHECK_EVERY_TICKS === 0);

      if (shouldCheckOrder && !isCheckingRef.current) {
        isCheckingRef.current = true;
        try {
          const order = await ordersApi.getOrderDetails(orderId, {
            skipToast: true,
          });
          if (isOrderPaid(order)) {
            completePaymentSuccess(false);
            return;
          }
        } catch {
          // Ignore transient network errors while polling
        } finally {
          isCheckingRef.current = false;
        }
      }

      // 3. Stop watching if user manually closed the unpaid payment tab
      if (popup?.closed) {
        stopPaymentWatch();
        paymentWindowRef.current = null;
        setIsWaitingPayment(false);
      }
    };

    const handleFocus = () => {
      checkPaymentStatus(true);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        checkPaymentStatus(true);
      }
    };

    focusHandlerRef.current = handleFocus;
    visibilityHandlerRef.current = handleVisibilityChange;
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    pollTimerRef.current = setInterval(
      () => checkPaymentStatus(false),
      PAYMENT_POLL_INTERVAL_MS,
    );
  };

  const handleNotesChange = (e) => {
    if (errorMessage) setErrorMessage(null);
    dispatch(updateSubmitCartData({ notes: e.target.value }));
  };

  const handleGoToOrders = () => {
    stopPaymentWatch();
    setIsWaitingPayment(false);
    dispatch(fetchCart());
    navigate("/orders", { replace: true });
  };

  const handleNext = async () => {
    if (isSubmitting || isRedirecting || isWaitingPayment) return;

    // 1. Client-side validation check
    const { isValid, error } = validateCheckoutData(submitCartDataWrapper);
    if (!isValid) {
      setErrorMessage(error);
      return;
    }
    setErrorMessage(null);

    // 2. Dispatch submit checkout to backend
    try {
      const result = await dispatch(
        submitCheckout(submitCartDataWrapper),
      ).unwrap();

      const paymentUrl =
        result?.payment_url || result?.data?.payment_url || null;

      const orderId =
        result?.order_id ??
        result?.data?.order_id ??
        result?.order?.id ??
        result?.data?.order?.id ??
        result?.id ??
        result?.data?.id ??
        null;

      // 3. If payment_url returned from backend, open in a new tab/page and watch payment status
      if (paymentUrl) {
        const paymentWindow = window.open(paymentUrl, "_blank");
        if (paymentWindow && !paymentWindow.closed) {
          startPaymentWatch(orderId, paymentWindow);
          return;
        }
        setIsRedirecting(true);
        window.location.href = paymentUrl;
        return;
      }

      // 4. If no payment_url (e.g. Cash on Delivery), open success modal directly
      openModal(OrderSuccessModal, {
        hideCloseButton: true,
        dismissible: false,
        orderId,
        modalClassName: "max-w-[440px] rounded-2xl",
      });
    } catch (err) {
      console.error("Order submission failed:", err);
      const message =
        typeof err === "string"
          ? err
          : err?.message || "فشل إتمام الطلب، يرجى المحاولة مرة أخرى";
      setErrorMessage(message);
    }
  };

  const isBusy = isSubmitting || isRedirecting || isWaitingPayment;

  return (
    <div className="py-6 md:py-8 px-4 md:px-0">
      <div className="w-full mx-auto md:w-[70%]">
        <h2 className="font-bold text-xl md:text-2xl mb-4 text-right">
          ملاحظات الطلب:
        </h2>
        <textarea
          id="order-notes"
          name="notes"
          rows="4"
          value={notes}
          onChange={handleNotesChange}
          disabled={isBusy}
          placeholder="ملاحظات"
          className="w-full rounded-2xl border border-gray-300 bg-white px-5 py-4 text-right text-base text-[#123340] placeholder-gray-400 resize-none focus:border-[#123340] focus:ring-0 transition disabled:opacity-60 disabled:cursor-not-allowed"
        ></textarea>

        {errorMessage && (
          <div className="flex items-center gap-2 text-red-600 font-bold text-sm md:text-base mt-3 bg-red-50 border border-red-200 p-3 rounded-xl animate-fadeIn">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {isWaitingPayment && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[#123340] font-bold text-sm md:text-base mt-3 bg-[#E2F1F4] border border-[#123340]/20 p-3.5 rounded-xl animate-fadeIn">
            <div className="flex items-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin shrink-0 text-secondary" />
              <span>
                تم فتح صفحة الدفع. سيتم تحويلك تلقائياً لصفحة طلباتي فور تأكيد
                الدفع...
              </span>
            </div>
            <button
              type="button"
              onClick={handleGoToOrders}
              className="shrink-0 bg-[#123340] hover:bg-[#154554] text-white text-xs sm:text-sm font-bold px-4 py-2 rounded-full cursor-pointer transition"
            >
              الانتقال لطلباتي
            </button>
          </div>
        )}

        <div className="flex items-center justify-between mt-8">
          <button
            type="button"
            onClick={handleNext}
            disabled={isBusy}
            className="bg-[#123340] hover:bg-[#154554] active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold text-base md:text-lg py-3 px-8 md:px-10 rounded-full shadow-md transition-all duration-200 cursor-pointer flex items-center gap-2"
          >
            {isWaitingPayment ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>جاري انتظار إتمام الدفع...</span>
              </>
            ) : isRedirecting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>جاري التحويل لصفحة الدفع...</span>
              </>
            ) : isSubmitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>جاري تأكيد الطلب...</span>
              </>
            ) : (
              <span>التالي</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => navigate(-1)}
            disabled={isBusy}
            className="bg-[#D0D0D0] hover:bg-[#c2c2c2] active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed text-[#123340] font-bold text-base md:text-lg py-3 px-8 md:px-10 rounded-full shadow-sm transition-all duration-200 cursor-pointer flex items-center gap-2"
          >
            رجوع
          </button>
        </div>
      </div>
    </div>
  );
}

export default OrderSNotes;
