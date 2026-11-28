/// <reference types="vite/client" />

import type { AmexApi } from '@shared/types'

declare global {
  interface Window {
    amex: AmexApi
  }
}

declare global {
  const __APP_BUILD__: string
}

export {}
