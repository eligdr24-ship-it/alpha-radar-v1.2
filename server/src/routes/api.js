import express from 'express';
import { narratives } from '../data/coins.js';
import { scoreCoin, makeTargets, formatPrice } from '../engines/scoring.js';
import { getMarketCoins, getMacroSnapshot } from '../services/marketData.js';
import { getFullMarketSnapshot } from '../services/fullMarketData.js';
import { sendTelegramAlert } from '../services/telegram.js';

const router = express.Router();

function decorateOpportunity(scored, mode) {
  const targets = makeTargets(scored, mode);
  return { ...scored, targets, display: {
    price: formatPrice(scored.price),
    buyZone: `${formatPrice(targets.buyZone[0])} - ${formatPrice(targets.buyZone[1])}`,
    target1: formatPrice(targets.target1),
    target2: formatPrice(targets.target2),
    stretch: formatPrice(targets.stretchTarget),
    invalidation: formatPrice(targets.invalidation)
  }};
}

router.get('/health', async (req,res)=>res.json({ ok:true, app:'Alpha Radar', version:'1.2.0-full-api-ready', liveMarketData: process.env.LIVE_MARKET_DATA !== 'false' }));

router.get('/dashboard', async (req,res)=>{
  const mode = req.query.mode || 'day';
  const full = await getFullMarketSnapshot();
  const market = full.market;
  const macro = full.macro;
  const opportunities = market.coins.map(c => decorateOpportunity(scoreCoin(c, mode), mode)).sort((a,b)=>b.conviction-a.conviction);
  const top = opportunities[0];
  res.json({
    version: '1.2.0',
    dataSource: market.source,
    integrations: full.integrations,
    emerging: full.emerging,
    updatedAt: new Date().toISOString(),
    macro,
    narratives,
    opportunities,
    alerts: [
      { type:'Live Data', title:`Market source: ${market.source}`, text:'CoinGecko live feed is preferred; Binance and mock fallback are built in.', age:'now' },
      { type:'Full API', title:'API connectors included', text:`DEX: ${full.integrations.dexScreener}, GeckoTerminal: ${full.integrations.geckoTerminal}, Reddit: ${full.integrations.reddit}`, age:'now' },
      top ? { type:'Opportunity', title:`Top ${top.direction} Setup: ${top.symbol}`, text:`Conviction ${top.conviction}/100 | Zone ${top.display.buyZone} | Target ${top.display.target1}`, age:'now' } : null,
      { type:'Telegram', title:'Telegram Alerts Ready', text:'Add TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID to activate sending.', age:'config' }
    ].filter(Boolean)
  });
});

router.get('/coin/:symbol', async (req,res)=>{
  const market = await getMarketCoins();
  const coin = market.coins.find(c=>c.symbol.toLowerCase() === req.params.symbol.toLowerCase());
  if (!coin) return res.status(404).json({ error:'Coin not found' });
  const mode = req.query.mode || 'day';
  const scored = scoreCoin(coin, mode);
  const item = decorateOpportunity(scored, mode);
  res.json({ ...item, reasoning:[
    `${scored.direction === 'LONG' ? 'Bullish' : 'Bearish'} structure detected on selected mode`,
    `Consensus score is ${scored.consensus}/100`,
    `Freshness score is ${scored.signals.freshness}/100`,
    `Market data source: ${market.source}`,
    'Targets generated from volatility, structure and risk model'
  ]});
});

router.post('/alerts/test-telegram', async (req,res)=>{
  const message = req.body?.message || 'Alpha Radar v1.1 test alert: Telegram integration is connected.';
  const result = await sendTelegramAlert(message);
  res.json(result);
});

router.get('/sources', (req,res)=>res.json({
  version: '1.2.0-full-api-ready',
  liveReady: true,
  connectedNow: ['CoinGecko public API', 'Binance fallback', 'DEX Screener public API', 'GeckoTerminal public API', 'Reddit public JSON', 'Fear & Greed API'],
  configuredByEnv: ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID', 'LIVE_MARKET_DATA', 'COINGLASS_API_KEY', 'COINMARKETCAP_API_KEY', 'X_BEARER_TOKEN', 'TWELVEDATA_API_KEY', 'POLYGON_API_KEY', 'FRED_API_KEY', 'ETHERSCAN_API_KEY', 'SOLSCAN_API_KEY'],
  paidOrKeyRequired: ['CoinGlass funding/OI/liquidations', 'X/Twitter sentiment', 'CoinMarketCap pro data', 'Gold/VIX/DXY quote provider', 'On-chain whale APIs'],
  note: 'Key-required APIs are wired by environment variables and return safe status until keys are added.'
}));

router.get('/integrations', async (req,res)=>{
  const full = await getFullMarketSnapshot();
  res.json({ version:'1.2.0', integrations: full.integrations, researchFeeds: full.researchFeeds });
});

router.get('/emerging', async (req,res)=>{
  const full = await getFullMarketSnapshot();
  res.json({ version:'1.2.0', source:['dexscreener','geckoterminal'], emerging: full.emerging });
});

export default router;
