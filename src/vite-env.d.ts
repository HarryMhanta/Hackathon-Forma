/// <reference types="vite/client" />

declare module '*.json?raw' {
  const content: string;
  export default content;
}

declare module '*.aps.json?raw' {
  const content: string;
  export default content;
}

