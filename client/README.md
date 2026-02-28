# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and Oxlint.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) (or [oxc](https://oxc.rs) when used in [rolldown-vite](https://vite.dev/guide/rolldown)) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## React Compiler

The React Compiler can be enabled with:

```bash
REACT_COMPILER=true bun run build
```

By default, production builds keep it off for faster and cleaner build output.

## Linting

This client now uses [Oxlint](https://oxc.rs/docs/guide/usage/linter.html) for linting.

- Run lint: `bun run lint`
- Config file: `.oxlintrc.json`
