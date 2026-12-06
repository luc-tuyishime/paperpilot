/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The API's address in production. Unset locally: the Vite proxy serves /api. */
  readonly VITE_API_BASE?: string
}
