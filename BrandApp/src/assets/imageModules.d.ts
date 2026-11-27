// Bundled images resolve to a Metro asset id (React Native's `ImageRequireSource`).
declare module '*.jpg' {
  const source: number;
  export default source;
}
