export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const USDC_DECIMALS = 6;
export const TOKEN_DECIMALS = 8;

export type TokenInfo = {
  symbol: string;
  name: string;
  /** Symbol of the underlying asset, used to find the CoinGecko RWA entry. */
  underlying: string;
  mint: string;
  decimals: number;
  /** Only verified tokens appear in the picker. */
  verified: boolean;
};

// TSLAx and NVDAx are intentionally absent: their mints must be verified
// against the xStocks catalog or CoinGecko before being added.
export const TOKENS: TokenInfo[] = [
  { symbol: "SPYx", name: "SPDR S&P 500 ETF", underlying: "SPY", mint: "XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W", decimals: 8, verified: true },
  { symbol: "AAPLx", name: "Apple", underlying: "AAPL", mint: "XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp", decimals: 8, verified: true },
  { symbol: "MSFTx", name: "Microsoft", underlying: "MSFT", mint: "XspzcW1PRtgf6Wj92HCiZdjzKCyFekVD8P5Ueh3dRMX", decimals: 8, verified: true },
  { symbol: "GOOGLx", name: "Alphabet", underlying: "GOOGL", mint: "XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN", decimals: 8, verified: true },
  { symbol: "AMZNx", name: "Amazon", underlying: "AMZN", mint: "Xs3eBt7uRfJX8QUs4suhyU8p2M6DoUDrJyWBa8LLZsg", decimals: 8, verified: true },
];

export const PICKER_TOKENS = TOKENS.filter((t) => t.verified);

export function getToken(symbol: string): TokenInfo | undefined {
  return PICKER_TOKENS.find((t) => t.symbol === symbol);
}
