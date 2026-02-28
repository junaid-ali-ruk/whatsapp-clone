import { Eye, EyeOff } from "lucide-react";
import { useState, type InputHTMLAttributes } from "react";

type AuthInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  type?: "text" | "email" | "password";
  tooltip: string;
  error?: string;
  showPasswordToggle?: boolean;
};

const inputClasses =
  "w-full border-b border-[#8a8886] bg-transparent px-0 py-2 text-[15px] text-[#242424] placeholder:text-[#605e5c] transition-all focus:border-[#0078D4] focus:shadow-[0_1px_0_0_#0078D4] focus:outline-none hover:border-[#323130]";

export function AuthInput({
  tooltip,
  type = "text",
  error,
  className,
  showPasswordToggle = false,
  ...props
}: AuthInputProps) {
  const [showPassword, setShowPassword] = useState(false);
  const actualType = showPasswordToggle ? (showPassword ? "text" : "password") : type;

  return (
    <div className="relative w-full text-left">
      <div className="group relative w-full">
        <input
          type={actualType}
          className={`${inputClasses} ${showPasswordToggle ? "pr-10" : ""} ${className ?? ""}`}
          {...props}
        />
        {showPasswordToggle ? (
          <button
            type="button"
            onClick={() => setShowPassword((previous) => !previous)}
            className="absolute right-0 top-1/2 z-10 -translate-y-1/2 p-1 text-[#605e5c] hover:text-[#242424] focus:outline-none"
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
          </button>
        ) : null}
        <div className="pointer-events-none absolute bottom-full left-0 z-20 mb-2 w-max max-w-[220px] rounded bg-[#242424] px-3 py-1.5 text-[12px] text-white opacity-0 shadow-sm transition-opacity duration-200 group-focus-within:opacity-100 group-hover:opacity-100">
          {tooltip}
          <div className="absolute left-4 top-full border-4 border-transparent border-t-[#242424]" />
        </div>
      </div>
      {error ? <p className="mt-1.5 text-[12px] text-[#a4262c]">{error}</p> : null}
    </div>
  );
}
