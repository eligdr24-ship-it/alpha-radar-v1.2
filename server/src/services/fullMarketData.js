import { getMarketCoins } from './marketData.js';
import { getDexScreenerTrending, getGeckoTerminalTrending, getCoinGlassLite, getRedditLite, getMacroAssets } from './externalApis.js';

function fmt(n) {
  if (!Number.isFinite(n)) return '$0';
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(2)}K`;
  return `$${n.toFixed(2)}`;
}

export async function getFullMarketSnapshot() {
  const [market, dex, gecko, coinglass, reddit, macro] = await Promise.all([
    getMarketCoins(),
    getDexScreenerTrending(),
    getGeckoTerminalTrending(),
    getCoinGlassLite(),
    getRedditLite(),
    getMacroAssets()
  ]);

  const emergingRaw = [...dex, ...gecko]
    .filter((x, idx, arr) => arr.findIndex(y => `${y.chain}:${y.symbol}` === `${x.chain}:${x.symbol}`) === idx)
    .sort((a, b) => (b.volume24h + b.liquidityUsd * 0.25 + Math.max(b.change24h, 0) * 10000) - (a.volume24h + a.liquidityUsd * 0.25 + Math.max(a.change24h, 0) * 10000))
    .slice(0, 12);

  const emerging = emergingRaw.map((x) => ({
    ...x,
    volume: fmt(x.volume24h),
    liquidity: fmt(x.liquidityUsd),
    earlyScore: Math.min(99, Math.round(45 + Math.log10(Math.max(x.volume24h, 1)) * 8 + Math.max(Math.min(x.change24h, 200), -50) * 0.12)),
    rugRisk: x.liquidityUsd < 50000 ? 88 : x.liquidityUsd < 250000 ? 64 : x.liquidityUsd < 1000000 ? 42 : 24
  }));

  return {
    market,
    macro,
    emerging,
    integrations: {
      marketData: market.source,
      dexScreener: dex.length > 0 ? 'live' : 'fallback/empty',
      geckoTerminal: gecko.length > 0 ? 'live' : 'fallback/empty',
      coinglass: coinglass.source,
      reddit: reddit.source,
      macro: macro.macroSource,
      telegram: Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) ? 'configured' : 'not-configured',
      coinMarketCap: process.env.COINMARKETCAP_API_KEY ? 'configured' : 'not-configured',
      xTwitter: process.env.X_BEARER_TOKEN ? 'configured' : 'not-configured',
      etherscan: process.env.ETHERSCAN_API_KEY ? 'configured' : 'not-configured',
      solscan: process.env.SOLSCAN_API_KEY ? 'configured' : 'not-configured'
    },
    researchFeeds: { coinglass, reddit }
  };
}
