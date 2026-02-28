import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef } from "react";
import { Outlet, useLocation, useOutlet } from "react-router";

function AuthLogo() {
  return (
    <div className="mb-8 flex items-center justify-center">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="35%"
        height="auto"
        fill="none"
        viewBox="0 0 256 256"
        aria-hidden="true"
      >
        <path
          d="m127 10h-0.51c-58.49 0-109.2 50.47-109.2 110.3 0 23.84 7.07 45.93 20.09 62.84l-20.35 62.87 68.93-25.73c13.19 5.84 26.48 8.51 40.8 8.51 8.3 0 16.39-1.09 22.94-2.54l-4.96-19.95c-5.52 1.32-10.94 1.83-17.4 1.83-11.33 0-21.39-2.03-30.3-5.7l18.51-68.65c-10.43-5.39-16.2-13.56-16.2-25.45 0-15.4 12.36-29.06 27.41-29.06h0.51c16.08 0 28.04 14.66 28.04 29.06 0 11.04-6.37 20.12-16.3 25.17l24.24 89.62c40.7-15.1 74.12-52.95 74.12-102.8 0-59.82-49.21-110.3-110.4-110.3zm49.42 182.8-13.49-50.33c9.3-10.69 13.04-20.63 13.04-33.52 0-26.78-21.19-50.22-49.15-50.22h-0.51c-26.29 0-47.99 21.89-47.99 50.06 0 13.16 5.01 24.09 13.7 33.83l-16.69 58.97-24.51 9.11 10.23-32.1c-14.23-16.2-22.83-32.9-22.83-57.7 0-47.95 39.55-90.68 88.27-90.68h0.51c49.72 0 87.9 41.93 87.9 89.98 0 29.38-15.2 55.76-38.48 72.6z"
          fill="url(#paint0)"
        />
        <defs>
          <linearGradient
            id="paint0"
            x1="42.35"
            x2="205.4"
            y1="214.3"
            y2="38.95"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#1A986A" offset="0" />
            <stop stopColor="#7ABB5C" offset=".66" />
            <stop stopColor="#A1CE57" offset="1" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}

export function AuthLayout() {
  const location = useLocation();
  const outlet = useOutlet();
  const routeOrder = [
    "/auth/login",
    "/auth/register",
    "/auth/forgot-password",
    "/auth/verify",
  ];

  const getRouteIndex = (path: string) => {
    const index = routeOrder.indexOf(path);
    return index >= 0 ? index : 0;
  };

  const currentRouteIndex = getRouteIndex(location.pathname);
  const previousRouteIndex = useRef(currentRouteIndex);
  const direction = currentRouteIndex >= previousRouteIndex.current ? 1 : -1;

  useEffect(() => {
    previousRouteIndex.current = currentRouteIndex;
  }, [currentRouteIndex]);

  return (
    <main className="min-h-screen bg-[#f3f2f1] px-4 py-8 text-[#242424]">
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-6xl items-center justify-center">
        <div className="w-full max-w-[440px] rounded-sm bg-white p-8 shadow-[0_2px_6px_rgba(0,0,0,0.2)] sm:p-10">
          <AuthLogo />
          <div className="relative overflow-hidden">
            <AnimatePresence initial={false} mode="wait" custom={direction}>
              <motion.div
                key={location.pathname}
                custom={direction}
                variants={{
                  enter: (dir) => ({ opacity: 0, x: 52 * dir, scale: 0.985 }),
                  center: { opacity: 1, x: 0, scale: 1 },
                  exit: (dir) => ({ opacity: 0, x: -52 * dir, scale: 0.985 }),
                }}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                className="w-full will-change-transform"
              >
                {outlet ?? <Outlet />}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </main>
  );
}
