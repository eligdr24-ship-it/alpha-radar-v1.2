import { coins as fallbackCoins, macro as fallbackMacro } from '../data/coins.js';

const COINGECKO_IDS = {
  BTC: 'bitcoin', ETH: 'ethereum', SOL: 'solana', XRP: 'ripple', BNB: 'binancecoin',
  DOGE: 'dogecoin', ADA: 'cardano', LINK: 'chainlink', SUI: 'sui', PEPE: 'pepe',
  WIF: 'dogwifcoin', BONK: 'bonk', SHIB: 'shiba-inu', FLOKI: 'floki', AVAX: 'avalanche-2',
  SEI: 'sei-network', JUP: 'jupiter-exchange-solana'
};

const BINANCE_SYMBOLS = ['BTCUSDT','ETHUSDT','SOLUSDT','XRPUSDT','BNBUSDT','DOGEUSDT','ADAUSDT','LINKUSDT','SUIUSDT','PEPEUSDT','WIFUSDT','BONKUSDT','SHIBUSDT','FLOKIUSDT','AVAXUSDT','SEIUSDT','JUPUSDT'];

let cache = { at: 0, coins: fallbackCoins, source: 'mock-fallback' };
const ttlMs = Number(process.env.MARKET_CACHE_TTL_MS || 120000);
const liveEnabled = process.env.LIVE_MARKET_DATA !== 'false';

function formatLargeUsd(n) {
  if (!Number.isFinite(n)) return '$0';
  if (n >= 1e12) return `$${(n/1e12).toFixed(2)}T`;
  if (n >= 1e9) return `$${(n/1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n/1e6).toFixed(2)}M`;
  if (n >= 1e3) return `$${(n/1e3).toFixed(2)}K`;
  return `$${n.toFixed(0)}`;
}

async function fetchJson(url, timeoutMs = 9000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { 'accept': 'application/json' }});
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fromCoinGecko() {
  const ids = Object.values(COINGECKO_IDS).join(',');
  const url = `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${ids}&order=market_cap_desc&per_page=250&page=1&sparkline=false&price_change_percentage=24h`;
  const data = await fetchJson(url);
  const bySymbol = new Map(data.map(c => [String(c.symbol).toUpperCase(), c]));
  return fallbackCoins.map(base => {
    const cg = bySymbol.get(base.symbol);
    if (!cg) return base;
    return {
      ...base,
      name: cg.name || base.name,
      price: Number(cg.current_price ?? base.price),
      change24h: Number(cg.price_change_percentage_24h ?? base.change24h),
      marketCap: formatLargeUsd(Number(cg.market_cap)),
      volume24h: formatLargeUsd(Number(cg.total_volume)),
      liveSource: 'coingecko'
    };
  });
}

async function fromBinance() {
  const url = 'https://api.binance.com/api/v3/ticker/24hr';
  const data = await fetchJson(url);
  const wanted = new Set(BINANCE_SYMBOLS);
  const bySymbol = new Map(data.filter(x => wanted.has(x.symbol)).map(x => [x.symbol.replace('USDT',''), x]));
  return fallbackCoins.map(base => {
    const bn = bySymbol.get(base.symbol);
    if (!bn) return base;
    const price = Number(bn.lastPrice || base.price);
    const quoteVolume = Number(bn.quoteVolume || 0);
    return {
      ...base,
      price,
      change24h: Number(bn.priceChangePercent || base.change24h),
      volume24h: quoteVolume ? formatLargeUsd(quoteVolume) : base.volume24h,
      liveSource: 'binance'
    };
  });
}

export async function getMarketCoins() {
  if (!liveEnabled) return { coins: fallbackCoins, source: 'mock-disabled' };
  if (Date.now() - cache.at < ttlMs) return { coins: cache.coins, source: cache.source };
  try {
    const coins = await fromCoinGecko();
    cache = { at: Date.now(), coins, source: 'coingecko-live' };
    return { coins, source: cache.source };
  } catch (cgErr) {
    try {
      const coins = await fromBinance();
      cache = { at: Date.now(), coins, source: 'binance-live' };
      return { coins, source: cache.source };
    } catch (bnErr) {
      cache = { at: Date.now(), coins: fallbackCoins, source: 'mock-fallback' };
      return { coins: fallbackCoins, source: cache.source, error: `${cgErr.message}; ${bnErr.message}` };
    }
  }
}

export async function getMacroSnapshot() {
  // V1.1 keeps macro mocked but live-ready. V1.2 can connect FRED/Yahoo/Polygon for VIX, DXY, Gold and Nasdaq.
  return { ...fallbackMacro, liveStatus: cache.source };
}
