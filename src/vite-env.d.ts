/// <reference types="vite/client" />

// Type declarations for raw imports
declare module '*.json?raw' {
  const content: string;
  export default content;
}

declare module '*.aps.json?raw' {
  const content: string;
  export default content;
}

