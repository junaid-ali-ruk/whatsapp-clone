import { useMemo, useRef } from "react";

type OtpInputProps = {
  value: string;
  onChange: (next: string) => void;
  name?: string;
  length?: number;
  disabled?: boolean;
  error?: string;
};

function updateAt(value: string, index: number, nextDigit: string, length: number) {
  const chars = value.padEnd(length, " ").slice(0, length).split("");
  chars[index] = nextDigit;
  return chars.join("").replace(/\s+$/g, "");
}

export function OtpInput({
  value,
  onChange,
  name = "code",
  length = 6,
  disabled = false,
  error,
}: OtpInputProps) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = useMemo(
    () => value.padEnd(length, " ").slice(0, length).split(""),
    [length, value],
  );

  return (
    <fieldset className="space-y-2" disabled={disabled}>
      <legend className="sr-only">Verification code</legend>
      <input type="hidden" name={name} value={value} />
      <div className="flex justify-center gap-2">
        {digits.map((digit, index) => (
          <input
            key={index}
            ref={(node) => {
              refs.current[index] = node;
            }}
            value={digit.trim()}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={1}
            onChange={(event) => {
              const raw = event.target.value;
              const onlyDigits = raw.replace(/\D/g, "");

              if (!onlyDigits) {
                onChange(updateAt(value, index, "", length));
                return;
              }

              if (onlyDigits.length > 1) {
                const next = value.padEnd(length, " ").slice(0, length).split("");
                for (let offset = 0; offset < onlyDigits.length; offset += 1) {
                  const nextIndex = index + offset;
                  if (nextIndex >= length) {
                    break;
                  }
                  next[nextIndex] = onlyDigits[offset];
                }
                const joined = next.join("").replace(/\s+$/g, "");
                onChange(joined);
                refs.current[Math.min(index + onlyDigits.length, length - 1)]?.focus();
                return;
              }

              const nextValue = updateAt(value, index, onlyDigits, length);
              onChange(nextValue);
              if (index < length - 1) {
                refs.current[index + 1]?.focus();
              }
            }}
            onPaste={(event) => {
              const pasted = event.clipboardData.getData("text").replace(/\D/g, "");
              if (!pasted) {
                return;
              }

              event.preventDefault();
              const chars = value.padEnd(length, " ").slice(0, length).split("");
              for (let offset = 0; offset < pasted.length; offset += 1) {
                const nextIndex = index + offset;
                if (nextIndex >= length) {
                  break;
                }
                chars[nextIndex] = pasted[offset] ?? "";
              }

              const joined = chars.join("").replace(/\s+$/g, "");
              onChange(joined);
              refs.current[Math.min(index + pasted.length, length - 1)]?.focus();
            }}
            onKeyDown={(event) => {
              if (event.key === "Backspace" && !digits[index].trim() && index > 0) {
                refs.current[index - 1]?.focus();
              }
            }}
            className={`h-14 w-12 border-b-2 bg-transparent text-center text-2xl font-semibold outline-none transition ${
              error
                ? "border-[#a4262c]"
                : "border-[#8a8886] focus:border-[#0078D4] focus:shadow-[0_1px_0_0_#0078D4]"
            }`}
            aria-label={`Digit ${index + 1}`}
          />
        ))}
      </div>
      {error ? <p className="text-[12px] text-[#a4262c]">{error}</p> : null}
    </fieldset>
  );
}
