import type { ReactNode } from "react";

type AuthCardProps = {
  title: string;
  subtitle?: string;
  children: ReactNode;
};

export function AuthCard({ title, subtitle, children }: AuthCardProps) {
  return (
    <section className="w-full text-center">
      <h1 className="text-[24px] font-semibold text-[#1b1b1b]">{title}</h1>
      {subtitle ? (
        <p className="mt-3 text-[14px] text-[#605e5c]">{subtitle}</p>
      ) : null}
      <div className="mt-6 w-full">{children}</div>
    </section>
  );
}
