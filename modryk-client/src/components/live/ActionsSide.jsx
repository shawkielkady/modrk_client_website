import { useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";

function ActionsSide({ onClick, className = "", ariaLabel = "رجوع" }) {
  const navigate = useNavigate();

  const handleClick = onClick || (() => navigate(-1));

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={ariaLabel}
      className={`bg-white text-[#123340] rounded-xl w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center shadow-md hover:bg-gray-100 active:scale-95 transition-all cursor-pointer shrink-0 ${className}`}
    >
      <ArrowRight className="w-5 h-5 sm:w-6 sm:h-6" strokeWidth={2.5} />
    </button>
  );
}

export default ActionsSide;
