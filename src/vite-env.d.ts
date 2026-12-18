/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_BSC_RPC_URL?: string
}

interface Window {
  ethereum?: import('./lib/providers').Eip1193Provider
  trustwallet?: import('./lib/providers').Eip1193Provider
  okxwallet?: import('./lib/providers').Eip1193Provider
  bitkeep?: { ethereum?: import('./lib/providers').Eip1193Provider }
  coinbaseWalletExtension?: import('./lib/providers').Eip1193Provider
}
