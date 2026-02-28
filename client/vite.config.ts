import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

type EnvLike = {
  REACT_COMPILER?: string;
};

export default defineConfig(({ mode }) => {
  const env = process.env as EnvLike;
  const enableReactCompiler =
    env.REACT_COMPILER === "true" || mode === "development";

  return {
    build: {
      rolldownOptions: {
        checks: {
          pluginTimings: false,
        },
      },
    },
    plugins: [
      tailwindcss(),
      react(
        enableReactCompiler
          ? {
              babel: {
                plugins: [["babel-plugin-react-compiler"]],
              },
            }
          : undefined,
      ),
    ],
  };
});
