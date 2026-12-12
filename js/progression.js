import { sfx } from './audio.js';
import { CARD_DEFS } from './cards.js';
import {
    CHEST_DEFS,
    SHOP_CHEST_ORDER,
    getChestUpgradeChance,
    buildChestRewards,
    renderChestSvg
} from './chests.js';
import {
    MAX_CARD_LEVEL,
    RARITY_START_LEVEL,
    getCardUpgradeXp
} from './kings-journey.js';
import { getArenaForTrophies } from './renderer-3d.js';

export function attachProgressionMethods(ClashGame) {
    Object.assign(ClashGame.prototype, {
    awardVictoryChest() {
        const emptyIdx = this.chestSlots.findIndex(slot => slot === null);
        if (emptyIdx === -1) return false;
        const r = Math.random();
        let tier = 'lucky';
        if (r < 0.02) tier = 'lightning';
        else if (r < 0.08) tier = 'magic';
        else if (r < 0.17) tier = 'giant';
        else if (r < 0.45) tier = 'gold_lucky';
        const def = CHEST_DEFS[tier] || CHEST_DEFS.lucky;
        this.chestSlots[emptyIdx] = { name: def.name, icon: '🎁', tier: def.tier };
        this.renderChestSlots();
        return true;
    },

    renderChestSlots() {
        const grid = document.getElementById('chest-slots-grid');
        if (!grid) return;
        grid.innerHTML = this.chestSlots.map((chest, idx) => {
            if (!chest) {
                return `
                    <div class="h-20 rounded-xl bg-slate-900/50 border-2 border-dashed border-white/20 flex flex-col items-center justify-center text-center p-1">
                        <span class="text-xs text-slate-400 font-bold">Leer</span>
                        <span class="text-[8px] text-slate-500">Gewinne Kampf</span>
                    </div>
                `;
            }
            const tier = chest.tier || 'lucky';
            const def = CHEST_DEFS[tier] || CHEST_DEFS.lucky;
            return `
                <div onclick="game.openChestSlot(${idx})" class="h-20 rounded-xl bg-gradient-to-b ${def.cardBg} border-2 ${def.accentBorder} shadow-lg flex flex-col items-center justify-between text-center p-1 cursor-pointer active:scale-95 transition">
                    <div class="mt-0.5">${renderChestSvg(tier, 'w-9 h-9')}</div>
                    <span class="text-[8px] font-clash text-white leading-tight truncate w-full">${def.name}</span>
                    <span class="px-1.5 py-0.2 rounded bg-emerald-500 font-clash text-[7px] text-white">ÖFFNEN</span>
                </div>
            `;
        }).join('');
    },

    toggleChestOddsInfo() {
        const box = document.getElementById('shop-odds-info');
        if (box) box.classList.toggle('hidden');
    },

    renderShopTab() {
        const container = document.getElementById('shop-chests-container');
        if (!container) return;

        const goldChests = SHOP_CHEST_ORDER
            .map(t => CHEST_DEFS[t])
            .filter(d => d && (d.currency === 'free' || d.currency === 'gold'));
        const gemChests = SHOP_CHEST_ORDER
            .map(t => CHEST_DEFS[t])
            .filter(d => d && d.currency === 'gems');

        const renderGridCard = (d) => {
            const isFree = d.currency === 'free';
            const claimed = isFree && this.freeChestClaimed;
            const priceLabel = isFree
                ? (claimed ? 'ABGEHOLT' : 'GRATIS')
                : `${d.cost.toLocaleString('de-DE')} 🪙`;
            const btnCls = isFree
                ? (claimed ? 'bg-slate-600 border-slate-800' : 'bg-emerald-500 border-emerald-700')
                : 'bg-amber-500 border-amber-700';
            return `
                <div ${isFree ? 'id="shop-free-chest"' : ''} onclick="game.buyShopChest('${d.name}', ${d.cost}, '${d.currency}', '${d.tier}')" class="bg-gradient-to-b ${d.cardBg} border-2 ${d.accentBorder} rounded-2xl p-2.5 flex flex-col items-center text-center cursor-pointer active:scale-95 transition shadow-lg relative overflow-hidden">
                    <span class="absolute top-1.5 right-1.5 text-[8px] font-black px-1.5 py-0.5 rounded-full bg-black/55 border border-white/15 text-amber-200">${d.badgeText}</span>
                    <div class="my-1">${renderChestSvg(d.tier, 'w-14 h-14')}</div>
                    <div class="font-clash text-sm text-white leading-tight">${d.name}</div>
                    <div class="text-[9px] text-slate-300 font-bold mb-2 leading-tight">${d.subtitle}</div>
                    <div ${isFree ? 'id="shop-free-btn"' : ''} class="w-full py-1.5 rounded-xl ${btnCls} font-clash text-xs text-white border-b-2 mt-auto">${priceLabel}</div>
                </div>
            `;
        };

        const renderBannerCard = (d) => `
            <div onclick="game.buyShopChest('${d.name}', ${d.cost}, '${d.currency}', '${d.tier}')" class="bg-gradient-to-r ${d.cardBg} rounded-2xl p-2.5 border-2 ${d.accentBorder} flex items-center justify-between gap-2.5 cursor-pointer active:scale-95 transition shadow-xl">
                <div class="flex items-center gap-2.5 min-w-0">
                    ${renderChestSvg(d.tier, 'w-14 h-14')}
                    <div class="min-w-0">
                        <div class="flex items-center gap-1.5">
                            <span class="font-clash text-sm text-white truncate">${d.name}</span>
                            <span class="text-[8px] font-black px-1.5 py-0.5 rounded-full bg-black/45 border border-white/20 text-amber-200 shrink-0">${d.badgeText}</span>
                        </div>
                        <div class="text-[10px] text-sky-100/90 font-bold leading-snug mt-0.5">${d.subtitle}</div>
                        <div class="text-[9px] text-amber-200/85 font-bold mt-0.5">🪙 ${d.goldRange[0].toLocaleString('de-DE')}–${d.goldRange[1].toLocaleString('de-DE')} • 🃏 ${d.cardStacks} Stapel</div>
                    </div>
                </div>
                <div class="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 font-clash text-xs text-white border-b-4 border-emerald-700 shrink-0">${d.cost.toLocaleString('de-DE')} 💎</div>
            </div>
        `;

        const dailyDeals = this.getDailyDeals();
        const purchased = (this.dailyShopState && Array.isArray(this.dailyShopState.purchasedSlots))
            ? this.dailyShopState.purchasedSlots
            : [];

        const renderDealCard = (deal, idx) => {
            const bought = purchased.includes(idx);
            const rarCls = deal.rarity ? `rarity-${deal.rarity}` : 'border-emerald-400 bg-gradient-to-b from-emerald-900/70 to-slate-950';
            const priceLabel = bought
                ? '✓ GEKAUFT'
                : (deal.cost === 0 ? 'GRATIS' : `${deal.cost.toLocaleString('de-DE')} 🪙`);
            const btnCls = bought
                ? 'bg-slate-700 border-slate-900 text-emerald-300'
                : (deal.cost === 0 ? 'bg-emerald-500 border-emerald-700 text-white' : 'bg-amber-500 border-amber-700 text-white');
            return `
                <div onclick="game.buyDailyDeal(${idx})" class="rounded-2xl border-2 ${rarCls} p-2 flex flex-col items-center text-center cursor-pointer active:scale-95 transition shadow-md relative ${bought ? 'opacity-65' : ''}">
                    <span class="absolute top-1 right-1 text-[8px] font-black px-1.5 py-0.5 rounded-full bg-black/60 text-amber-200">${deal.qtyLabel}</span>
                    <div class="text-2xl my-1">${deal.icon}</div>
                    <div class="font-clash text-[11px] text-white leading-tight truncate w-full">${deal.title}</div>
                    <div class="w-full py-1 mt-1.5 rounded-lg ${btnCls} font-clash text-[10px] border-b-2">${priceLabel}</div>
                </div>
            `;
        };

        container.innerHTML = `
            <div class="flex items-center justify-between mb-1.5 px-0.5">
                <span class="text-[10px] font-clash text-sky-300 uppercase tracking-wider">🛒 Tagesangebote (Karten-Shop)</span>
                <span class="text-[9px] font-bold text-slate-400">Täglich neu</span>
            </div>
            <div id="shop-daily-deals-grid" class="grid grid-cols-3 gap-2 mb-3.5">
                ${dailyDeals.map((d, i) => renderDealCard(d, i)).join('')}
            </div>

            <div class="text-[10px] font-clash text-amber-200 uppercase tracking-wider mb-1.5 px-0.5">🪙 Gold- & Gratis-Truhen</div>
            <div class="grid grid-cols-2 gap-2.5 mb-3">
                ${goldChests.map(renderGridCard).join('')}
            </div>

            <div class="text-[10px] font-clash text-emerald-300 uppercase tracking-wider mb-1.5 px-0.5">💎 Premium- & Legendäre Truhen</div>
            <div class="flex flex-col gap-2.5 pb-4">
                ${gemChests.map(renderBannerCard).join('')}
            </div>
        `;
    },

    getDailyShopDayKey() {
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    },

    ensureDailyShopState() {
        const key = this.getDailyShopDayKey();
        if (!this.dailyShopState || this.dailyShopState.dayKey !== key) {
            this.dailyShopState = { dayKey: key, purchasedSlots: [] };
        }
        if (!Array.isArray(this.dailyShopState.purchasedSlots)) {
            this.dailyShopState.purchasedSlots = [];
        }
        return this.dailyShopState;
    },

    getDailyDeals() {
        const st = this.ensureDailyShopState();
        // Deterministic daily seed from YYYY-MM-DD
        let seed = 0;
        for (let i = 0; i < st.dayKey.length; i++) {
            seed = ((seed * 31) + st.dayKey.charCodeAt(i)) >>> 0;
        }
        const pickFrom = (arr, salt, excludeIds) => {
            const filtered = arr.filter(c => !excludeIds.has(c.id));
            const pool = filtered.length ? filtered : arr;
            const chosen = pool[(seed + salt * 7919) % pool.length];
            if (chosen) excludeIds.add(chosen.id);
            return chosen;
        };

        const used = new Set();
        const commons = CARD_DEFS.filter(c => c.rarity === 'common');
        const rares = CARD_DEFS.filter(c => c.rarity === 'rare');
        const epics = CARD_DEFS.filter(c => c.rarity === 'epic');
        const legendaries = CARD_DEFS.filter(c => c.rarity === 'legendary');

        const c1 = pickFrom(commons, 1, used);
        const c2 = pickFrom(commons, 2, used);
        const r1 = pickFrom(rares, 3, used);
        const e1 = pickFrom(epics, 4, used);
        const l1 = pickFrom(legendaries, 5, used);

        const freeMode = seed % 3;
        const freeDeal = freeMode === 0
            ? { type: 'gold', title: 'Gratis Gold', icon: '🪙', amount: 350, qtyLabel: '+350', cost: 0, rarity: null }
            : freeMode === 1
                ? { type: 'gems', title: 'Gratis Juwelen', icon: '💎', amount: 25, qtyLabel: '+25', cost: 0, rarity: null }
                : { type: 'card', cardId: c1.id, title: c1.name, icon: c1.icon, amount: 35, qtyLabel: 'x35', cost: 0, rarity: c1.rarity };

        return [
            freeDeal,
            { type: 'card', cardId: c1.id, title: c1.name, icon: c1.icon, amount: 60, qtyLabel: 'x60', cost: 480, rarity: c1.rarity },
            { type: 'card', cardId: c2.id, title: c2.name, icon: c2.icon, amount: 100, qtyLabel: 'x100', cost: 750, rarity: c2.rarity },
            { type: 'card', cardId: r1.id, title: r1.name, icon: r1.icon, amount: 25, qtyLabel: 'x25', cost: 950, rarity: r1.rarity },
            { type: 'card', cardId: e1.id, title: e1.name, icon: e1.icon, amount: 8, qtyLabel: 'x8', cost: 1800, rarity: e1.rarity },
            { type: 'card', cardId: l1.id, title: l1.name, icon: l1.icon, amount: 2, qtyLabel: 'x2', cost: 3800, rarity: l1.rarity }
        ];
    },

    buyDailyDeal(slotIdx) {
        const st = this.ensureDailyShopState();
        const deals = this.getDailyDeals();
        const deal = deals[slotIdx];
        if (!deal) return false;

        if (st.purchasedSlots.includes(slotIdx)) {
            sfx.playError();
            this.showToast('Dieses Tagesangebot hast du heute schon gekauft! ✅');
            return false;
        }
        if (deal.cost > 0 && this.gold < deal.cost) {
            sfx.playError();
            this.showToast(`Nicht genug Gold (${deal.cost.toLocaleString('de-DE')} 🪙 benötigt)!`);
            return false;
        }

        if (deal.cost > 0) this.gold -= deal.cost;
        st.purchasedSlots.push(slotIdx);

        if (deal.type === 'gold') {
            this.gold += deal.amount;
            this.showToast(`+${deal.amount} Gold aus den Tagesangeboten! 🪙`);
        } else if (deal.type === 'gems') {
            this.gems += deal.amount;
            this.showToast(`+${deal.amount} Juwelen aus den Tagesangeboten! 💎`);
        } else if (deal.type === 'card' && deal.cardId) {
            const prog = this.getCardProg(deal.cardId);
            prog.count += deal.amount;
            this.showToast(`+${deal.amount}x ${deal.title} gekauft! ${deal.icon}`);
            this.renderLobbyDeckBuilder();
        }

        sfx.playTowerDestroy();
        this.renderShopTab();
        this.updateLobbyUI();
        if (typeof window.saveGameData === 'function') window.saveGameData();
        return true;
    },

    openChestSlot(idx) {
        const chest = this.chestSlots[idx];
        if (!chest) return;
        this.chestSlots[idx] = null;
        this.renderChestSlots();
        this.triggerChestModal(chest);
    },

    getStarLevelMeta(stars) {
        const map = {
            1: { label: '1-STERN STUFE • GEWÖHNLICH', emblem: '⭐', cubeBg: 'radial-gradient(circle, rgba(148,163,184,0.45) 0%, rgba(15,23,42,0.1) 70%)', border: '#94a3b8' },
            2: { label: '2-STERNE STUFE • SELTEN (1.35×)', emblem: '💠', cubeBg: 'radial-gradient(circle, rgba(251,146,60,0.55) 0%, rgba(15,23,42,0.1) 70%)', border: '#fdba74' },
            3: { label: '3-STERNE STUFE • EPISCH (1.85×)', emblem: '🔮', cubeBg: 'radial-gradient(circle, rgba(192,132,252,0.6) 0%, rgba(15,23,42,0.1) 70%)', border: '#f0abfc' },
            4: { label: '4-STERNE STUFE • LEGENDÄR (2.5×)', emblem: '🌟', cubeBg: 'radial-gradient(circle, rgba(45,212,191,0.65) 0%, rgba(15,23,42,0.1) 70%)', border: '#99f6e4' },
            5: { label: '5-STERNE STUFE • JACKPOT! (3.8×)', emblem: '👑', cubeBg: 'radial-gradient(circle, rgba(253,224,71,0.75) 0%, rgba(225,29,72,0.35) 55%, rgba(15,23,42,0.1) 75%)', border: '#fef08a' }
        };
        return map[stars] || map[1];
    },

    buildSingleLuckyReward(stars, tier = 'lucky') {
        const arenaNum = 1 + Math.floor((this.trophies || 0) / 300);
        const list = buildChestRewards(tier, stars, arenaNum);
        return list[list.length - 1] || list[0];
    },

    triggerChestModal(chest) {
        const tier = (chest && chest.tier && CHEST_DEFS[chest.tier]) ? chest.tier : 'lucky';
        const def = CHEST_DEFS[tier];
        const initialStars = def.startStars || 1;

        this.openingChest = {
            name: (chest && chest.name) || def.name,
            tier,
            tapsLeft: 4,
            stars: initialStars,
            revealed: false,
            rewards: [],
            revealIndex: -1,
            showingSummary: false,
            reward: null
        };

        document.getElementById('chest-modal-title').textContent = this.openingChest.name.toUpperCase();
        const rewardBox = document.getElementById('chest-reward-display');
        if (rewardBox) {
            rewardBox.classList.add('hidden');
            rewardBox.classList.remove('flex');
        }
        const summaryBox = document.getElementById('chest-summary-grid');
        if (summaryBox) summaryBox.classList.add('hidden');

        const visual = document.getElementById('chest-visual');
        if (visual) {
            visual.classList.remove('hidden');
            visual.innerHTML = renderChestSvg(tier, 'w-32 h-32');
        }
        const badge = document.getElementById('chest-remaining-badge');
        if (badge) badge.classList.remove('hidden');

        this.renderChestUpgradeState();
        document.getElementById('chest-open-modal').classList.remove('hidden');
    },

    renderChestUpgradeState() {
        const oc = this.openingChest;
        if (!oc) return;
        const meta = this.getStarLevelMeta(oc.stars);

        const starsRow = document.getElementById('chest-stars-row');
        if (starsRow) {
            starsRow.innerHTML = [1, 2, 3, 4, 5].map(s =>
                `<span class="${s <= oc.stars ? 'scale-110 drop-shadow-[0_0_8px_#fde047]' : 'opacity-25'} transition-all">⭐</span>`
            ).join('');
        }

        const banner = document.getElementById('chest-rarity-banner');
        if (banner) {
            banner.textContent = meta.label;
            banner.style.borderColor = meta.border;
        }

        const cube = document.getElementById('chest-visual');
        if (cube) {
            cube.style.background = meta.cubeBg;
            cube.style.borderColor = meta.border;
        }

        const badge = document.getElementById('chest-remaining-badge');
        if (badge) {
            if (!oc.revealed) {
                badge.textContent = oc.tapsLeft;
                badge.classList.remove('hidden');
            } else if (!oc.showingSummary) {
                const rem = Math.max(0, oc.rewards.length - 1 - oc.revealIndex);
                badge.textContent = rem;
                if (rem > 0) badge.classList.remove('hidden');
                else badge.classList.add('hidden');
            } else {
                badge.classList.add('hidden');
            }
        }

        const hint = document.getElementById('chest-modal-hint');
        if (hint) {
            if (!oc.revealed) {
                hint.textContent = `TIPPE ${oc.tapsLeft}x ZUM VERBESSERN!`;
            } else if (!oc.showingSummary) {
                const rem = oc.rewards.length - 1 - oc.revealIndex;
                hint.textContent = rem > 0 ? `TIPPE FÜR NÄCHSTE KARTE (${rem} ÜBRIG)!` : 'TIPPE FÜR ÜBERSICHT!';
            } else {
                hint.textContent = 'TIPPE ZUM SCHLIESSEN!';
            }
        }
    },

    _renderCurrentChestRewardCard() {
        const oc = this.openingChest;
        if (!oc || !oc.rewards[oc.revealIndex]) return;
        const item = oc.rewards[oc.revealIndex];
        const rarityBorder = {
            common: 'border-slate-300 bg-slate-900/95',
            rare: 'border-orange-400 bg-gradient-to-b from-orange-950/90 to-slate-950',
            epic: 'border-fuchsia-400 bg-gradient-to-b from-fuchsia-950/90 to-slate-950',
            legendary: 'border-teal-300 bg-gradient-to-b from-teal-900/90 via-purple-950 to-slate-950 shadow-[0_0_24px_rgba(45,212,191,0.55)]'
        };
        const rewardBox = document.getElementById('chest-reward-display');
        if (rewardBox) {
            rewardBox.className = `flex flex-col items-center justify-center border-2 rounded-2xl p-4 my-3 ${rarityBorder[item.rarity] || rarityBorder.common}`;
        }
        const iconEl = document.getElementById('reward-item-icon');
        const amtEl = document.getElementById('reward-item-amount');
        const nameEl = document.getElementById('reward-item-name');
        if (iconEl) iconEl.textContent = item.icon;
        if (amtEl) amtEl.textContent = item.amount;
        if (nameEl) nameEl.textContent = item.name;
    },

    tapOpenChest() {
        if (!this.openingChest) return;
        const oc = this.openingChest;
        const visual = document.getElementById('chest-visual');

        // Phase 1: 4 Lucky Star Upgrade Taps
        if (oc.tapsLeft > 0) {
            if (visual) {
                visual.classList.remove('animate-chest-shake');
                void visual.offsetWidth;
                visual.classList.add('animate-chest-shake');
            }
            oc.tapsLeft--;
            const upgradeChance = getChestUpgradeChance(oc.tier, oc.stars);
            if (oc.stars < 5 && Math.random() < upgradeChance) {
                oc.stars++;
                sfx.playTowerDestroy();
            } else {
                sfx.playDeploy();
            }

            if (oc.tapsLeft === 0) {
                oc.revealed = true;
                const arenaNum = 1 + Math.floor((this.trophies || 0) / 300);
                oc.rewards = buildChestRewards(oc.tier, oc.stars, arenaNum);
                oc.reward = oc.rewards[0] || null;
                oc.revealIndex = 0;

                // Grant ALL rewards immediately so closing/reloading never loses loot
                for (const r of oc.rewards) {
                    if (r.type === 'gold') this.gold += r.val;
                    else if (r.type === 'gems') this.gems += r.val;
                    else if (r.type === 'card' && r.cardId) {
                        this.getCardProg(r.cardId).count += r.val;
                    }
                }

                if (visual) visual.classList.add('hidden');
                this._renderCurrentChestRewardCard();
            }
            this.renderChestUpgradeState();
            return;
        }

        // Phase 2: Reveal each reward card one by one (Common -> Rare -> Epic -> Legendary!)
        if (!oc.showingSummary && oc.revealIndex < oc.rewards.length - 1) {
            oc.revealIndex++;
            const cur = oc.rewards[oc.revealIndex];
            if (cur && (cur.rarity === 'legendary' || cur.rarity === 'epic')) {
                sfx.playTowerDestroy();
            } else {
                sfx.playDeploy();
            }
            this._renderCurrentChestRewardCard();
            this.renderChestUpgradeState();
            return;
        }

        // Phase 3: Show Summary Grid of everything received from the chest
        if (!oc.showingSummary && oc.rewards.length > 1) {
            oc.showingSummary = true;
            const rewardBox = document.getElementById('chest-reward-display');
            if (rewardBox) {
                rewardBox.classList.add('hidden');
                rewardBox.classList.remove('flex');
            }
            const summaryBox = document.getElementById('chest-summary-grid');
            if (summaryBox) {
                summaryBox.innerHTML = oc.rewards.map(r => `
                    <div class="rounded-xl bg-slate-900/90 border rarity-${r.rarity || 'common'} p-2 flex flex-col items-center text-center">
                        <span class="text-2xl leading-none mb-1">${r.icon}</span>
                        <span class="font-clash text-[10px] text-amber-200 leading-tight">${r.amount}</span>
                    </div>
                `).join('');
                summaryBox.classList.remove('hidden');
            }
            this.renderChestUpgradeState();
            return;
        }

        // Phase 4: Close modal & refresh lobby
        document.getElementById('chest-open-modal').classList.add('hidden');
        this.openingChest = null;
        this.renderLobbyDeckBuilder();
        this.updateLobbyUI();
    },

    getPassTiers() {
        const tiers = [];
        let cumulativeCrowns = 0;
        const passChestMap = {
            3: 'lucky',
            6: 'gold_lucky',
            9: 'giant',
            12: 'gold_lucky',
            18: 'epic',
            21: 'magic',
            24: 'lightning',
            27: 'mega_lightning',
            30: 'legendary_king'
        };
        for (let t = 1; t <= 30; t++) {
            const crownsNeeded = Math.min(15, 3 + Math.floor((t - 1) * 0.45));
            cumulativeCrowns += crownsNeeded;

            let reward;
            if (t === 30) {
                const def = CHEST_DEFS.legendary_king;
                reward = { icon: '👑', title: def.name, desc: '2× Legendär + 1.300+ Karten! Finale Hauptbelohnung!', type: 'chest', tier: 'legendary_king' };
            } else if (t % 5 === 0) {
                const jokerAmt = 20 + Math.floor(t / 5) * 15;
                reward = { icon: '🃏', title: `${jokerAmt}x Karten-Joker`, desc: 'Sofort auf beliebige Karte anwenden!', type: 'joker', val: jokerAmt };
            } else if (passChestMap[t]) {
                const cTier = passChestMap[t];
                const def = CHEST_DEFS[cTier] || CHEST_DEFS.lucky;
                reward = { icon: '🎁', title: def.name, desc: def.subtitle, type: 'chest', tier: cTier };
            } else if (t % 2 === 0) {
                const goldAmt = 450 + t * 140;
                reward = { icon: '🪙', title: `${goldAmt.toLocaleString('de-DE')} Gold`, desc: 'Für Karten-Upgrades & Shop', type: 'gold', val: goldAmt };
            } else {
                const gemAmt = 20 + Math.floor(t * 2.5);
                reward = { icon: '💎', title: `${gemAmt} Juwelen`, desc: 'Seltene Edelsteine für Premium-Truhen', type: 'gems', val: gemAmt };
            }

            tiers.push({ tier: t, crownsNeeded, cumulativeCrowns, reward });
        }
        return tiers;
    },

    openPassModal() {
        this.renderPassRoyaleModal();
        document.getElementById('pass-royale-modal').classList.remove('hidden');
    },

    closePassModal() {
        document.getElementById('pass-royale-modal').classList.add('hidden');
    },

    renderPassRoyaleModal() {
        const tiers = this.getPassTiers();
        const currentTierObj = tiers.find(t => this.passCrowns < t.cumulativeCrowns) || tiers[tiers.length - 1];
        const prevCum = currentTierObj.cumulativeCrowns - currentTierObj.crownsNeeded;
        const crownsInTier = Math.max(0, Math.min(currentTierObj.crownsNeeded, this.passCrowns - prevCum));

        document.getElementById('pass-modal-tier-label').textContent = `Stufe ${currentTierObj.tier} / 30`;
        document.getElementById('pass-modal-crown-progress').textContent = `${crownsInTier} / ${currentTierObj.crownsNeeded} 👑`;
        document.getElementById('pass-modal-bar').style.width = `${Math.round((crownsInTier / currentTierObj.crownsNeeded) * 100)}%`;

        const listEl = document.getElementById('pass-tiers-list');
        listEl.innerHTML = tiers.map(item => {
            const unlocked = this.passCrowns >= item.cumulativeCrowns;
            const claimed = this.claimedPassTiers.includes(item.tier);
            const isFinal = item.tier === 30;
            const visualHtml = item.reward.type === 'chest'
                ? renderChestSvg(item.reward.tier, 'w-10 h-10')
                : item.reward.icon;

            let actionBtn = '';
            if (claimed) {
                actionBtn = `<span class="px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-600 font-clash text-xs text-emerald-400">ABGEHOLT ✓</span>`;
            } else if (unlocked) {
                actionBtn = `<button onclick="game.claimPassTier(${item.tier})" class="px-3.5 py-2 rounded-xl bg-gradient-to-b from-emerald-400 to-green-600 hover:from-emerald-300 hover:to-green-500 border-b-4 border-green-800 font-clash text-xs text-white animate-bounce cursor-pointer">EINSAMMELN</button>`;
            } else {
                actionBtn = `<span class="px-2.5 py-1 rounded-xl bg-slate-950/80 border border-white/10 font-clash text-xs text-slate-400">🔒 ${item.cumulativeCrowns} 👑</span>`;
            }

            return `
                <div class="rounded-2xl p-2.5 border-2 ${isFinal ? 'bg-gradient-to-r from-amber-900/90 via-rose-900/80 to-purple-900/90 border-yellow-300 shadow-lg' : (unlocked && !claimed ? 'bg-slate-800/95 border-amber-400' : 'bg-slate-900/85 border-slate-700')} flex items-center justify-between gap-2.5">
                    <div class="flex items-center gap-2.5">
                        <div class="w-9 h-9 rounded-xl ${unlocked ? 'bg-amber-400 text-amber-950' : 'bg-slate-800 text-slate-300'} border border-white/30 font-clash text-sm flex items-center justify-center shrink-0" style="${unlocked ? 'text-shadow:none;' : ''}">
                            ${item.tier}
                        </div>
                        <div class="w-11 h-11 rounded-xl bg-slate-950/80 border border-amber-300/40 flex items-center justify-center text-2xl shrink-0">
                            ${visualHtml}
                        </div>
                        <div>
                            <div class="font-clash text-sm text-white leading-tight">${item.reward.title}</div>
                            <div class="text-[10px] font-bold text-slate-300">${item.reward.desc}</div>
                        </div>
                    </div>
                    <div class="shrink-0">${actionBtn}</div>
                </div>
            `;
        }).join('');
    },

    claimPassTier(tierNum) {
        const tiers = this.getPassTiers();
        const item = tiers.find(t => t.tier === tierNum);
        if (!item || this.passCrowns < item.cumulativeCrowns || this.claimedPassTiers.includes(tierNum)) return;

        this.claimedPassTiers.push(tierNum);

        if (item.reward.type === 'gold') {
            this.gold += item.reward.val;
            sfx.playDeploy();
            this.showToast(`+${item.reward.val.toLocaleString('de-DE')} Gold aus Pass Royale! 🪙`);
            this.checkPassLoopReset();
        } else if (item.reward.type === 'gems') {
            this.gems += item.reward.val;
            sfx.playDeploy();
            this.showToast(`+${item.reward.val} Juwelen aus Pass Royale! 💎`);
            this.checkPassLoopReset();
        } else if (item.reward.type === 'chest') {
            this.triggerChestModal({ name: item.reward.title, icon: item.reward.icon, tier: item.reward.tier });
            this.checkPassLoopReset();
        } else if (item.reward.type === 'joker') {
            this.openJokerPicker(item.reward.val, tierNum);
        }

        this.renderPassRoyaleModal();
        this.updateLobbyUI();
    },

    updateLobbyUI() {
        const pNameEl = document.getElementById('hud-player-name');
        if (pNameEl) pNameEl.textContent = this.playerName || '• NEON •';
        const goldEl = document.getElementById('hud-gold');
        const gemsEl = document.getElementById('hud-gems');
        const trophiesEl = document.getElementById('hud-trophies');
        if (goldEl) goldEl.textContent = this.gold.toLocaleString('de-DE');
        if (gemsEl) gemsEl.textContent = this.gems.toLocaleString('de-DE');
        if (trophiesEl) trophiesEl.textContent = this.trophies.toLocaleString('de-DE');

        const kjProg = typeof this.getKingXpProgress === 'function'
            ? this.getKingXpProgress()
            : { kingLevel: 1 + Math.floor((this.kingXp || 0) / 100), pct: Math.max(8, (this.kingXp || 0) % 100) };
        const lvlEl = document.getElementById('hud-level');
        const xpFillEl = document.getElementById('hud-xp-fill');
        if (lvlEl) lvlEl.textContent = kjProg.kingLevel;
        if (xpFillEl) xpFillEl.style.width = `${Math.max(8, kjProg.pct)}%`;

        const kjBadge = document.getElementById('king-journey-badge');
        if (kjBadge && typeof this.getUnclaimedKingsJourneyCount === 'function') {
            const unclaimedKj = this.getUnclaimedKingsJourneyCount();
            if (unclaimedKj > 0) {
                kjBadge.textContent = unclaimedKj > 9 ? '9+' : String(unclaimedKj);
                kjBadge.classList.remove('hidden');
            } else {
                kjBadge.classList.add('hidden');
            }
        }

        const tiers = this.getPassTiers();
        const currentTierObj = tiers.find(t => this.passCrowns < t.cumulativeCrowns) || tiers[tiers.length - 1];
        const prevCum = currentTierObj.cumulativeCrowns - currentTierObj.crownsNeeded;
        const crownsInTier = Math.max(0, Math.min(currentTierObj.crownsNeeded, this.passCrowns - prevCum));
        const tierEl = document.getElementById('hud-pass-tier');
        const crownsEl = document.getElementById('hud-pass-crowns');
        if (tierEl) tierEl.textContent = currentTierObj.tier;
        if (crownsEl) crownsEl.textContent = `${crownsInTier}/${currentTierObj.crownsNeeded}`;

        const subEl = document.getElementById('hud-clan-subtitle');
        const noClanView = document.getElementById('no-clan-view');
        const joinedClanView = document.getElementById('joined-clan-view');
        if (this.clanName) {
            const me = this.getMyClanMember();
            if (subEl) subEl.textContent = `${this.clanName} • ${me.role}`;
            if (noClanView) noClanView.classList.add('hidden');
            if (joinedClanView) joinedClanView.classList.remove('hidden');
            const activeClanNameEl = document.getElementById('active-clan-name');
            if (activeClanNameEl) activeClanNameEl.textContent = this.clanName;
            const roleBadgeEl = document.getElementById('active-clan-my-role');
            if (roleBadgeEl) roleBadgeEl.textContent = me.role;
            const onlineInfoEl = document.getElementById('active-clan-online-info');
            if (onlineInfoEl) onlineInfoEl.textContent = `Mitglieder: ${this.clanMembers.length}/50 • Tippe für Clan-Liste 📋`;
        } else {
            if (subEl) subEl.textContent = 'Kein Clan';
            if (noClanView) noClanView.classList.remove('hidden');
            if (joinedClanView) joinedClanView.classList.add('hidden');
            const clanSearch = document.getElementById('clan-browser-search');
            if (typeof this.renderClanBrowser === 'function') {
                this.renderClanBrowser(clanSearch ? clanSearch.value : '');
            }
        }

        const arenaInfo = getArenaForTrophies(this.trophies || 0);
        const arenaNum = arenaInfo.id;
        const arenaTitle = arenaInfo.name;
        const arenaEl = document.getElementById('lobby-arena-name');
        if (arenaEl) arenaEl.textContent = `Arena ${arenaNum} • ${arenaTitle}`;
        const emblemEl = document.getElementById('lobby-arena-emblem');
        if (emblemEl) emblemEl.textContent = arenaInfo.emblem || '🏟️';
        const miniGrass = document.getElementById('lobby-arena-mini-grass');
        if (miniGrass && arenaInfo.theme) {
            miniGrass.style.background = `linear-gradient(180deg, ${arenaInfo.theme.grassA} 0%, ${arenaInfo.theme.grassB} 100%)`;
        }
        const miniRiver = document.getElementById('lobby-arena-mini-river');
        if (miniRiver && arenaInfo.theme && Array.isArray(arenaInfo.theme.river2d)) {
            miniRiver.style.background = `linear-gradient(90deg, ${arenaInfo.theme.river2d[0]}, ${arenaInfo.theme.river2d[1]}, ${arenaInfo.theme.river2d[2]})`;
        }
        const barEl = document.getElementById('lobby-trophy-bar');
        if (barEl) barEl.style.width = `${arenaInfo.progressPct}%`;

        const unclaimedTr = this.getTrophyRoadMilestones().filter(m => this.trophies >= m.trophies && !this.claimedTrophyMilestones.includes(m.trophies)).length;
        const trBadge = document.getElementById('trophy-road-badge');
        if (trBadge) {
            if (unclaimedTr > 0) {
                trBadge.textContent = unclaimedTr;
                trBadge.classList.remove('hidden');
            } else {
                trBadge.classList.add('hidden');
            }
        }

        if (typeof this.getUnclaimedEventsCount === 'function') {
            const unclaimedEvents = this.getUnclaimedEventsCount();
            const evBadge = document.getElementById('events-nav-badge');
            if (evBadge) {
                if (unclaimedEvents > 0) {
                    evBadge.textContent = unclaimedEvents;
                    evBadge.classList.remove('hidden');
                } else {
                    evBadge.classList.add('hidden');
                }
            }
        }

        this.renderChestSlots();
        const shopCont = document.getElementById('shop-chests-container');
        if (shopCont && !shopCont.children.length && typeof this.renderShopTab === 'function') {
            this.renderShopTab();
        }
    },

    getTrophyRoadMilestones() {
        return [
            { trophies: 30, arena: 'Arena 1 • Koboldstadion', icon: '🪙', title: '500 Gold', type: 'gold', val: 500 },
            { trophies: 60, arena: 'Arena 1 • Koboldstadion', icon: '🎁', title: 'Silber-Truhe', type: 'chest', tier: 'lucky' },
            { trophies: 100, arena: 'Arena 1 • Koboldstadion', icon: '🃏', title: '25x Karten-Joker', type: 'joker', val: 25 },
            { trophies: 150, arena: 'Arena 1 • Koboldstadion', icon: '💎', title: '45 Juwelen', type: 'gems', val: 45 },
            { trophies: 220, arena: 'Arena 1 • Koboldstadion', icon: '🎁', title: 'Gold-Truhe', type: 'chest', tier: 'gold_lucky' },
            { trophies: 300, arena: 'Arena 2 • Knochengrube', icon: '🪙', title: '1.200 Gold', type: 'gold', val: 1200 },
            { trophies: 400, arena: 'Arena 2 • Knochengrube', icon: '🃏', title: '50x Karten-Joker', type: 'joker', val: 50 },
            { trophies: 500, arena: 'Arena 2 • Knochengrube', icon: '🎁', title: 'Riesen-Truhe', type: 'chest', tier: 'giant' },
            { trophies: 600, arena: 'Arena 3 • Barbarenschüssel', icon: '💎', title: '90 Juwelen', type: 'gems', val: 90 },
            { trophies: 750, arena: 'Arena 3 • Barbarenschüssel', icon: '🪙', title: '2.500 Gold', type: 'gold', val: 2500 },
            { trophies: 900, arena: 'Arena 4 • P.E.K.K.A-Spielplatz', icon: '🎁', title: 'Magie-Truhe', type: 'chest', tier: 'magic' },
            { trophies: 1050, arena: 'Arena 4 • P.E.K.K.A-Spielplatz', icon: '🃏', title: '85x Karten-Joker', type: 'joker', val: 85 },
            { trophies: 1200, arena: 'Arena 5 • Zaubertal', icon: '🪙', title: '4.500 Gold', type: 'gold', val: 4500 },
            { trophies: 1350, arena: 'Arena 5 • Zaubertal', icon: '💎', title: '180 Juwelen', type: 'gems', val: 180 },
            { trophies: 1500, arena: 'Arena 6 • Königliche Arena', icon: '🎁', title: 'Mega-Blitz-Truhe', type: 'chest', tier: 'mega_lightning' },
            { trophies: 1750, arena: 'Arena 6 • Königliche Arena', icon: '🃏', title: '140x Karten-Joker', type: 'joker', val: 140 },
            { trophies: 2000, arena: 'Arena 7 • Gefrorener Gipfel ❄️', icon: '🎁', title: 'Epische Truhe', type: 'chest', tier: 'epic' },
            { trophies: 2300, arena: 'Arena 7 • Gefrorener Gipfel ❄️', icon: '🪙', title: '7.500 Gold', type: 'gold', val: 7500 },
            { trophies: 2600, arena: 'Arena 8 • Dschungelarena 🌴', icon: '💎', title: '220 Juwelen', type: 'gems', val: 220 },
            { trophies: 2950, arena: 'Arena 8 • Dschungelarena 🌴', icon: '🎁', title: 'Blitz-Truhe', type: 'chest', tier: 'lightning' },
            { trophies: 3300, arena: 'Arena 9 • Elektrotal ⚡', icon: '🃏', title: '180x Karten-Joker', type: 'joker', val: 180 },
            { trophies: 3750, arena: 'Arena 9 • Elektrotal ⚡', icon: '🪙', title: '12.000 Gold', type: 'gold', val: 12000 },
            { trophies: 4200, arena: 'Arena 10 • Gruselstadt 🎃', icon: '🎁', title: 'Magie-Truhe', type: 'chest', tier: 'magic' },
            { trophies: 4600, arena: 'Arena 10 • Gruselstadt 🎃', icon: '💎', title: '300 Juwelen', type: 'gems', val: 300 },
            { trophies: 5000, arena: 'Arena 10 • Gruselstadt 🎃', icon: '👑', title: 'Legendäre Königs-Truhe', type: 'chest', tier: 'legendary_king' },
            { trophies: 5500, arena: 'Arena 11 • Drachentherme 🐉', icon: '🪙', title: '18.000 Gold', type: 'gold', val: 18000 },
            { trophies: 6000, arena: 'Arena 11 • Drachentherme 🐉', icon: '🃏', title: '250x Karten-Joker', type: 'joker', val: 250 },
            { trophies: 6500, arena: 'Arena 11 • Drachentherme 🐉', icon: '🎁', title: 'Mega-Blitz-Truhe', type: 'chest', tier: 'mega_lightning' },
            { trophies: 7000, arena: 'Arena 12 • Legendäre Arena 🏆', icon: '💎', title: '500 Juwelen', type: 'gems', val: 500 },
            { trophies: 7250, arena: 'Arena 12 • Legendäre Arena 🏆', icon: '🪙', title: '30.000 Gold', type: 'gold', val: 30000 },
            { trophies: 7500, arena: 'Arena 12 • Legendäre Arena 🏆', icon: '👑', title: 'Legendäre Königs-Truhe', type: 'chest', tier: 'legendary_king' }
        ];
    },

    openTrophyRoadModal() {
        this.renderTrophyRoadModal();
        document.getElementById('trophy-road-modal').classList.remove('hidden');
    },

    closeTrophyRoadModal() {
        document.getElementById('trophy-road-modal').classList.add('hidden');
    },

    renderTrophyRoadModal() {
        const milestones = this.getTrophyRoadMilestones();
        document.getElementById('tr-modal-subtitle').textContent = `Deine Trophäen: ${this.trophies.toLocaleString('de-DE')} 🏆`;

        const listEl = document.getElementById('trophy-road-list');
        let lastArena = '';
        listEl.innerHTML = milestones.map(m => {
            const unlocked = this.trophies >= m.trophies;
            const claimed = this.claimedTrophyMilestones.includes(m.trophies);
            const visualHtml = m.type === 'chest'
                ? renderChestSvg(m.tier, 'w-10 h-10')
                : m.icon;
            let headerHtml = '';
            if (m.arena !== lastArena) {
                lastArena = m.arena;
                headerHtml = `
                    <div class="mt-1 mb-0.5 px-3 py-1 rounded-xl bg-sky-900/80 border border-sky-400/50 font-clash text-xs text-amber-300 flex items-center justify-between">
                        <span>🏟️ ${m.arena}</span>
                        <span class="text-[10px] text-sky-200">${m.trophies} 🏆</span>
                    </div>
                `;
            }

            let actionBtn = '';
            if (claimed) {
                actionBtn = `<span class="px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-600 font-clash text-xs text-emerald-400">ABGEHOLT ✓</span>`;
            } else if (unlocked) {
                actionBtn = `<button onclick="game.claimTrophyMilestone(${m.trophies})" class="px-3.5 py-2 rounded-xl bg-gradient-to-b from-emerald-400 to-green-600 hover:from-emerald-300 hover:to-green-500 border-b-4 border-green-800 font-clash text-xs text-white animate-bounce cursor-pointer">EINSAMMELN</button>`;
            } else {
                actionBtn = `<span class="px-2.5 py-1 rounded-xl bg-slate-950/80 border border-white/10 font-clash text-xs text-slate-400">🔒 ${m.trophies} 🏆</span>`;
            }

            return `
                ${headerHtml}
                <div class="rounded-2xl p-2.5 border-2 ${unlocked && !claimed ? 'bg-slate-800/95 border-amber-400 shadow-lg' : 'bg-slate-900/85 border-slate-700'} flex items-center justify-between gap-2.5">
                    <div class="flex items-center gap-2.5">
                        <div class="px-2.5 py-1.5 rounded-xl ${unlocked ? 'bg-amber-400 text-amber-950' : 'bg-slate-800 text-slate-400'} border border-white/25 font-clash text-xs shrink-0" style="${unlocked ? 'text-shadow:none;' : ''}">
                            ${m.trophies} 🏆
                        </div>
                        <div class="w-11 h-11 rounded-xl bg-slate-950/80 border border-sky-400/40 flex items-center justify-center text-2xl shrink-0">
                            ${visualHtml}
                        </div>
                        <div>
                            <div class="font-clash text-sm text-white leading-tight">${m.title}</div>
                            <div class="text-[10px] font-bold text-slate-400">Trophäen-Meilenstein</div>
                        </div>
                    </div>
                    <div class="shrink-0">${actionBtn}</div>
                </div>
            `;
        }).join('');
    },

    claimTrophyMilestone(trophiesReq) {
        const m = this.getTrophyRoadMilestones().find(item => item.trophies === trophiesReq);
        if (!m || this.trophies < m.trophies || this.claimedTrophyMilestones.includes(trophiesReq)) return;

        this.claimedTrophyMilestones.push(trophiesReq);

        if (m.type === 'gold') {
            this.gold += m.val;
            sfx.playDeploy();
            this.showToast(`+${m.val.toLocaleString('de-DE')} Gold vom Trophäenpfad! 🪙`);
        } else if (m.type === 'gems') {
            this.gems += m.val;
            sfx.playDeploy();
            this.showToast(`+${m.val} Juwelen vom Trophäenpfad! 💎`);
        } else if (m.type === 'chest') {
            this.triggerChestModal({ name: m.title, icon: m.icon, tier: m.tier });
        } else if (m.type === 'joker') {
            this.openJokerPicker(m.val);
        }

        this.renderTrophyRoadModal();
        this.updateLobbyUI();
    },

    openJokerPicker(amount, sourceTier = null) {
        this.pendingJoker = { amount, sourceTier };
        document.getElementById('joker-picker-subtitle').textContent = `Wähle sofort eine Karte für +${amount} Kopien aus!`;

        const grid = document.getElementById('joker-cards-grid');
        grid.innerHTML = CARD_DEFS.map(c => {
            const prog = this.getCardProg(c.id);
            const req = this.getUpgradeRequirement(prog.level);
            return `
                <div onclick="game.applyJokerToCard('${c.id}')" class="cursor-pointer rounded-xl border-2 rarity-${c.rarity} p-1.5 flex flex-col items-center relative shadow-md hover:scale-105 active:scale-95 transition">
                    <span class="absolute -top-1.5 -left-1.5 w-4 h-4 rounded-full bg-fuchsia-600 border border-white font-clash text-[10px] flex items-center justify-center">${c.cost}</span>
                    <span class="text-2xl my-0.5">${c.icon}</span>
                    <span class="text-[9px] font-black text-white truncate w-full text-center">${c.name}</span>
                    <span class="text-[8px] font-bold text-amber-300">Lvl ${prog.level} (${prog.count}/${req.cardsNeeded})</span>
                </div>
            `;
        }).join('');

        document.getElementById('joker-picker-modal').classList.remove('hidden');
    },

    applyJokerToCard(cardId) {
        if (!this.pendingJoker) return;
        const { amount } = this.pendingJoker;
        const card = CARD_DEFS.find(c => c.id === cardId);
        const prog = this.getCardProg(cardId);
        prog.count += amount;

        this.pendingJoker = null;
        document.getElementById('joker-picker-modal').classList.add('hidden');

        sfx.playTowerDestroy();
        this.showToast(`+${amount}x ${card.name} durch Joker erhalten! 🃏`);

        this.checkPassLoopReset();
        if (!document.getElementById('pass-royale-modal').classList.contains('hidden')) {
            this.renderPassRoyaleModal();
        }
        this.renderLobbyDeckBuilder();
        this.updateLobbyUI();
    },

    checkPassLoopReset() {
        if (this.claimedPassTiers.length >= 30) {
            const tiers = this.getPassTiers();
            const maxNeeded = tiers[tiers.length - 1].cumulativeCrowns;
            this.passCrowns = Math.max(0, this.passCrowns - maxNeeded);
            this.claimedPassTiers = [];
            this.showToast('🎉 Alle 30 Stufen geschafft! Pass Royale startet von vorne! 🔄');
        }
    },

    getCardProg(cardId) {
        const card = CARD_DEFS.find(c => c.id === cardId);
        const minLv = (card && RARITY_START_LEVEL[card.rarity]) || 1;
        if (!this.cardProgress[cardId]) {
            this.cardProgress[cardId] = { level: minLv, count: 0 };
        } else {
            if (this.cardProgress[cardId].level < minLv) this.cardProgress[cardId].level = minLv;
            if (this.cardProgress[cardId].level > MAX_CARD_LEVEL) this.cardProgress[cardId].level = MAX_CARD_LEVEL;
        }
        return this.cardProgress[cardId];
    },

    getUpgradeRequirement(level) {
        if (level >= MAX_CARD_LEVEL) {
            return { cardsNeeded: 0, goldNeeded: 0, isMax: true };
        }
        const cardsTable = [0, 2, 4, 10, 20, 50, 100, 200, 400, 800, 1000, 1500, 2500, 4000, 5000, 6000];
        const goldTable = [0, 5, 20, 50, 150, 400, 1000, 2000, 4000, 8000, 15000, 25000, 35000, 50000, 75000, 100000];
        const cardsNeeded = cardsTable[level] || Math.min(6000, Math.pow(2, level));
        const goldNeeded = goldTable[level] || level * level * 250;
        return { cardsNeeded, goldNeeded, isMax: false };
    },

    getStatMultiplier(level) {
        // Base card stats in js/cards.js are Tournament Standard (Level 11), scaling +10% per level (Levels 1–16)
        const lv = Math.max(1, Math.min(MAX_CARD_LEVEL, Number(level) || 1));
        return Math.pow(1.10, lv - 11);
    },

    ensureDeckSlots() {
        const defaultDecks = [
            ['hogrider', 'valkyrie', 'wizard', 'thelog', 'zap', 'minionhorde', 'knight', 'cannon'],
            ['hogrider', 'musketeer', 'icegolem', 'cannon', 'skeletons', 'icespirit', 'fireball', 'thelog'],
            ['pekka', 'bandit', 'royalghost', 'ewiz', 'magicarcher', 'ramrider', 'poison', 'zap'],
            ['goblinbarrel', 'princess', 'knight', 'infernotower', 'skarmy', 'icespirit', 'rocket', 'thelog'],
            ['golem', 'nightwitch', 'babydragon', 'lumberjack', 'megaminion', 'lightning', 'tornado', 'barbarians'],
            ['lavahound', 'balloon', 'megaminion', 'infernodragon', 'guards', 'fireball', 'zap', 'bombtower'],
            ['graveyard', 'icewizard', 'babydragon', 'knight', 'tornado', 'poison', 'bombtower', 'skeletons'],
            ['royalgiant', 'hunter', 'ewiz', 'darkprince', 'megaminion', 'fireball', 'thelog', 'electrospirit'],
            ['goblingiant', 'sparky', 'minipekka', 'ewiz', 'darkprince', 'megaminion', 'zap', 'arrows'],
            ['megaknight', 'miner', 'wallbreakers', 'firecracker', 'prince', 'infernodragon', 'zap', 'arrows']
        ];

        const sanitizeSlot = (arr, allowNull = true) => {
            const out = [];
            const seen = new Set();
            const src = Array.isArray(arr) ? arr : [];
            for (let i = 0; i < 8; i++) {
                const id = src[i];
                if (id && CARD_DEFS.some(c => c.id === id) && !seen.has(id)) {
                    out.push(id);
                    seen.add(id);
                } else {
                    out.push(allowNull ? null : null);
                }
            }
            return out;
        };

        if (!Array.isArray(this.deckSlots) || this.deckSlots.length !== 10) {
            this.deckSlots = defaultDecks.map(d => sanitizeSlot(d, false));
            if (Array.isArray(this.selectedDeckIds) && this.selectedDeckIds.length > 0) {
                this.deckSlots[0] = sanitizeSlot(this.selectedDeckIds, true);
            }
        } else {
            for (let i = 0; i < 10; i++) {
                this.deckSlots[i] = sanitizeSlot(this.deckSlots[i], true);
            }
        }

        if (typeof this.activeDeckSlot !== 'number' || this.activeDeckSlot < 0 || this.activeDeckSlot > 9) {
            this.activeDeckSlot = 0;
        }

        // Sync active deck with selectedDeckIds (e.g. if a deck was copied from Leaderboard/Battle Log)
        if (Array.isArray(this.selectedDeckIds) && this.selectedDeckIds.length === 8) {
            const sanitizedActive = sanitizeSlot(this.selectedDeckIds, true);
            this.deckSlots[this.activeDeckSlot] = sanitizedActive;
            this.selectedDeckIds = sanitizedActive;
        } else {
            this.selectedDeckIds = this.deckSlots[this.activeDeckSlot];
        }
        return this.deckSlots;
    },

    getFilledDeckIds() {
        this.ensureDeckSlots();
        return this.selectedDeckIds.filter(id => id && CARD_DEFS.some(c => c.id === id));
    },

    isActiveDeckComplete() {
        return this.getFilledDeckIds().length === 8;
    },

    ensureCompleteDeckOrWarn() {
        const count = this.getFilledDeckIds().length;
        if (count === 8) return true;
        sfx.playError();
        const missing = 8 - count;
        this.showToast(`Deck ${this.activeDeckSlot + 1} hat erst ${count}/8 Karten! Füge noch ${missing} hinzu. 🃏`);
        if (typeof this.switchTab === 'function') this.switchTab('cards');
        return false;
    },

    switchDeckSlot(slotIdx) {
        this.ensureDeckSlots();
        const idx = Math.max(0, Math.min(9, Number(slotIdx) || 0));
        this.activeDeckSlot = idx;
        this.selectedDeckIds = this.deckSlots[idx];
        this.pendingEquipCardId = null;
        this.renderLobbyDeckBuilder();
        this.updateLobbyUI();
        this.showToast(`Kampfdeck ${idx + 1} ausgewählt! 🃏`);
        return idx;
    },

    renderLobbyDeckBuilder() {
        const deckGrid = document.getElementById('active-deck-grid');
        const collGrid = document.getElementById('card-collection-grid');
        if (!deckGrid || !collGrid) return;

        this.ensureDeckSlots();

        // Render 1–10 Deck Slot Switcher Bar
        const slotTabsEl = document.getElementById('deck-slot-tabs');
        if (slotTabsEl) {
            slotTabsEl.innerHTML = this.deckSlots.map((deck, idx) => {
                const isActive = idx === this.activeDeckSlot;
                const filled = deck.filter(Boolean).length;
                const incompleteDot = filled < 8 ? `<span class="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-rose-500 border border-slate-900"></span>` : '';
                const cls = isActive
                    ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-amber-950 border-yellow-100 scale-105 shadow-md'
                    : 'bg-slate-800/90 hover:bg-slate-700 text-slate-300 border-white/15';
                return `
                    <button type="button" onclick="game.switchDeckSlot(${idx})" title="Kampfdeck ${idx + 1} (${filled}/8)" class="relative h-7 rounded-lg border font-clash text-xs flex items-center justify-center cursor-pointer transition ${cls}" style="${isActive ? 'text-shadow:none;' : ''}">
                        ${idx + 1}${incompleteDot}
                    </button>
                `;
            }).join('');
        }

        const filledCards = this.selectedDeckIds.map(id => id ? CARD_DEFS.find(c => c.id === id) : null).filter(Boolean);
        const filledCount = filledCards.length;
        const avg = filledCount > 0
            ? (filledCards.reduce((sum, c) => sum + c.cost, 0) / filledCount).toFixed(1)
            : '0.0';

        const titleEl = document.getElementById('active-deck-title');
        if (titleEl) {
            titleEl.textContent = `KAMPFDECK ${this.activeDeckSlot + 1} (${filledCount}/8)`;
            titleEl.className = filledCount < 8 ? 'font-clash text-sm text-rose-300' : 'font-clash text-sm text-sky-300';
        }
        const avgEl = document.getElementById('avg-elixir');
        if (avgEl) avgEl.textContent = avg;
        const leadEl = document.getElementById('lobby-deck-lead-icon');
        if (leadEl) leadEl.textContent = filledCards[0] ? filledCards[0].icon : '🃏';
        const collCountEl = document.getElementById('collection-count');
        if (collCountEl) collCountEl.textContent = CARD_DEFS.length;

        const renderCardTile = (c, onClickFn, isDeckSlot = false) => {
            const prog = this.getCardProg(c.id);
            const req = this.getUpgradeRequirement(prog.level);
            const canUpgrade = prog.count >= req.cardsNeeded;
            const pct = Math.min(100, Math.round((prog.count / req.cardsNeeded) * 100));
            const highlightClass = isDeckSlot && this.pendingEquipCardId ? 'ring-4 ring-emerald-400 animate-pulse' : '';

            const displayName = typeof this.getCardName === 'function' ? this.getCardName(c) : c.name;
            return `
                <div onclick="${onClickFn}" class="cursor-pointer rounded-xl border-2 rarity-${c.rarity} p-1.5 flex flex-col items-center relative shadow-md hover:scale-105 transition ${highlightClass}">
                    <span class="absolute -top-1.5 -left-1.5 w-4 h-4 rounded-full bg-fuchsia-600 border border-white font-clash text-[10px] flex items-center justify-center">${c.cost}</span>
                    ${canUpgrade ? `<span class="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-emerald-500 border border-white font-clash text-[10px] text-white flex items-center justify-center animate-bounce">⬆</span>` : ''}
                    <span class="text-2xl my-0.5">${c.icon}</span>
                    <span class="text-[9px] font-black text-white truncate w-full text-center">${displayName}</span>
                    <span class="text-[8px] font-bold text-amber-300">Lvl ${prog.level}</span>
                    <div class="w-full h-2.5 bg-slate-950/90 rounded-full border border-white/20 mt-0.5 overflow-hidden relative flex items-center justify-center">
                        <div class="absolute left-0 top-0 bottom-0 ${canUpgrade ? 'bg-emerald-500' : 'bg-sky-500'}" style="width: ${pct}%;"></div>
                        <span class="relative z-10 text-[7px] font-black text-white leading-none">${prog.count}/${req.cardsNeeded}</span>
                    </div>
                </div>
            `;
        };

        deckGrid.innerHTML = this.selectedDeckIds.map((id, idx) => {
            const c = id ? CARD_DEFS.find(card => card.id === id) : null;
            if (!c) {
                const highlightEmpty = this.pendingEquipCardId
                    ? 'border-emerald-400 bg-emerald-950/50 animate-pulse'
                    : 'border-sky-400/45 bg-slate-950/60 hover:border-amber-300/80';
                return `
                    <div onclick="game.handleDeckCardTap(null, ${idx})" class="cursor-pointer rounded-xl border-2 border-dashed ${highlightEmpty} p-1.5 min-h-[86px] flex flex-col items-center justify-center text-center transition">
                        <span class="text-xl text-sky-300/80 leading-none mb-1">＋</span>
                        <span class="text-[9px] font-clash text-slate-300">LEER</span>
                        <span class="text-[7px] font-bold text-slate-400 mt-0.5">Karte wählen</span>
                    </div>
                `;
            }
            return renderCardTile(c, `game.handleDeckCardTap('${c.id}', ${idx})`, true);
        }).join('');

        const benchCards = CARD_DEFS.filter(c => !this.selectedDeckIds.includes(c.id));
        collGrid.innerHTML = benchCards.map(c =>
            renderCardTile(c, `game.openCardDetail('${c.id}')`, false)
        ).join('');
    },

    handleDeckCardTap(cardId, deckIdx) {
        this.ensureDeckSlots();
        if (this.pendingEquipCardId) {
            const newId = this.pendingEquipCardId;
            this.selectedDeckIds[deckIdx] = newId;
            this.deckSlots[this.activeDeckSlot] = this.selectedDeckIds;
            this.pendingEquipCardId = null;
            this.renderLobbyDeckBuilder();
            this.updateLobbyUI();
            const newCard = CARD_DEFS.find(c => c.id === newId);
            this.showToast(`${newCard.name} ins Deck ${this.activeDeckSlot + 1} eingewechselt! ✅`);
            return;
        }
        if (!cardId) {
            this.showToast('Tippe unten auf eine Karte und dann auf „INS DECK +“! 🃏');
            return;
        }
        this.openCardDetail(cardId);
    },

    openCardDetail(cardId) {
        const card = CARD_DEFS.find(c => c.id === cardId);
        if (!card) return;
        this.ensureDeckSlots();
        this.inspectedCardId = cardId;

        const prog = this.getCardProg(cardId);
        const req = this.getUpgradeRequirement(prog.level);
        const isMax = Boolean(req.isMax || prog.level >= MAX_CARD_LEVEL);
        const mult = this.getStatMultiplier(prog.level);
        const nextMult = isMax ? mult : this.getStatMultiplier(prog.level + 1);
        const canUpgrade = !isMax && prog.count >= req.cardsNeeded && this.gold >= req.goldNeeded;
        const hasEnoughCards = !isMax && prog.count >= req.cardsNeeded;

        const rarityLabels = {
            common: 'Gewöhnlich',
            rare: 'Selten',
            epic: 'Episch',
            legendary: 'Legendär'
        };
        const typeLabels = {
            troop: 'Truppe',
            building: 'Gebäude',
            spell: 'Zauber',
            spell_zap: 'Zauber',
            spell_log: 'Zauber',
            spell_barrel: 'Zauber',
            spell_poison: 'Zauber',
            spell_graveyard: 'Zauber',
            spell_freeze: 'Zauber',
            spell_tornado: 'Zauber',
            spell_lightning: 'Zauber'
        };

        document.getElementById('cd-name').textContent = card.name;
        document.getElementById('cd-rarity').textContent = rarityLabels[card.rarity] || 'Gewöhnlich';
        document.getElementById('cd-type').textContent = typeLabels[card.type] || 'Truppe';
        document.getElementById('cd-cost').textContent = card.cost;
        document.getElementById('cd-icon').textContent = card.icon;
        document.getElementById('cd-level-badge').textContent = isMax ? `MAX Lv. ${MAX_CARD_LEVEL}` : `Level ${prog.level}`;

        const frame = document.getElementById('cd-card-frame');
        frame.className = `w-20 h-24 rounded-2xl border-2 rarity-${card.rarity} flex flex-col items-center justify-between p-1.5 relative shrink-0 shadow-lg`;

        document.getElementById('cd-progress-text').textContent = isMax ? 'MAX LEVEL ✨' : `${prog.count} / ${req.cardsNeeded}`;
        const pct = isMax ? 100 : Math.min(100, Math.round((prog.count / Math.max(1, req.cardsNeeded)) * 100));
        document.getElementById('cd-progress-fill').style.width = `${pct}%`;

        const hint = document.getElementById('cd-upgrade-hint');
        if (isMax) {
            hint.textContent = `👑 Maximales Karten-Level (${MAX_CARD_LEVEL}) erreicht!`;
            hint.className = 'text-[11px] font-bold text-amber-300 mt-1.5';
        } else if (canUpgrade) {
            hint.textContent = `Bereit zum Verbessern! (+${getCardUpgradeXp(prog.level + 1)} 👑 XP) ⬆️`;
            hint.className = 'text-[11px] font-bold text-emerald-300 mt-1.5';
        } else if (hasEnoughCards) {
            hint.textContent = `Noch ${(req.goldNeeded - this.gold).toLocaleString('de-DE')} Gold nötig!`;
            hint.className = 'text-[11px] font-bold text-amber-300 mt-1.5';
        } else {
            hint.textContent = `Noch ${req.cardsNeeded - prog.count} Karten nötig`;
            hint.className = 'text-[11px] font-bold text-slate-300 mt-1.5';
        }

        const stats = [];
        if (card.hp) {
            const curHp = Math.round(card.hp * mult);
            const bonusHp = isMax ? 0 : (Math.round(card.hp * nextMult) - curHp);
            stats.push({ icon: '❤️', label: 'Trefferpunkte', val: `${curHp}`, bonus: bonusHp > 0 ? `+${bonusHp}` : '' });
        }
        if (card.dmg) {
            const curDmg = Math.round(card.dmg * mult);
            const bonusDmg = isMax ? 0 : (Math.round(card.dmg * nextMult) - curDmg);
            stats.push({ icon: '⚔️', label: 'Schaden', val: `${curDmg}`, bonus: bonusDmg > 0 ? `+${bonusDmg}` : '' });
        }
        if (card.dmg && card.hitSpeed) {
            const dps = Math.round((card.dmg * mult) / card.hitSpeed);
            stats.push({ icon: '💥', label: 'Schaden/Sek.', val: `${dps}`, bonus: '' });
        }
        if (card.towerDmg) {
            const curTd = Math.round(card.towerDmg * mult);
            const bonusTd = isMax ? 0 : (Math.round(card.towerDmg * nextMult) - curTd);
            stats.push({ icon: '🏰', label: 'Turmschaden', val: `${curTd}`, bonus: bonusTd > 0 ? `+${bonusTd}` : '' });
        }
        if (card.range) {
            stats.push({ icon: '🎯', label: 'Reichweite', val: `${card.range}`, bonus: '' });
        }
        if (card.speed) {
            const spdTxt = card.speed >= 2.2 ? 'Sehr schnell' : (card.speed >= 1.7 ? 'Schnell' : (card.speed >= 1.3 ? 'Mittel' : 'Langsam'));
            stats.push({ icon: '👟', label: 'Tempo', val: spdTxt, bonus: '' });
        }
        if (card.targetType) {
            const tgtTxt = card.targetType === 'all' ? 'Luft & Boden' : (card.targetType === 'buildings' ? 'Nur Gebäude' : 'Boden');
            stats.push({ icon: '👁️', label: 'Ziele', val: tgtTxt, bonus: '' });
        }
        if (card.count && card.count > 1) {
            stats.push({ icon: '👥', label: 'Anzahl', val: `x${card.count}`, bonus: '' });
        }

        document.getElementById('cd-stats-grid').innerHTML = stats.map(s => `
            <div class="bg-slate-900/90 border border-white/10 rounded-xl px-2.5 py-2 flex items-center gap-2">
                <span class="text-lg">${s.icon}</span>
                <div>
                    <div class="text-[10px] text-slate-400 font-bold leading-none">${s.label}</div>
                    <div class="font-clash text-sm text-white leading-tight mt-0.5">
                        ${s.val} ${s.bonus ? `<span class="text-emerald-400 text-[11px]">${s.bonus}</span>` : ''}
                    </div>
                </div>
            </div>
        `).join('');

        const upgBtn = document.getElementById('cd-upgrade-btn');
        document.getElementById('cd-upgrade-cost').textContent = isMax ? 'MAX ✨' : `${req.goldNeeded.toLocaleString('de-DE')} 🪙`;
        if (canUpgrade) {
            upgBtn.classList.remove('opacity-50', 'grayscale');
        } else {
            upgBtn.classList.add('opacity-50', 'grayscale');
        }

        const inDeck = this.selectedDeckIds.includes(cardId);
        const hasEmptySlot = this.selectedDeckIds.includes(null);
        const useBtn = document.getElementById('cd-use-btn');
        const useLbl = document.getElementById('cd-use-label');
        if (inDeck) {
            useLbl.textContent = 'ENTFERNEN ✕';
            useBtn.className = 'py-2.5 px-3 rounded-2xl bg-gradient-to-b from-rose-500 to-red-700 hover:from-rose-400 hover:to-red-600 border-b-4 border-red-900 font-clash text-sm text-white flex flex-col items-center justify-center cursor-pointer active:translate-y-0.5 transition';
        } else {
            useLbl.textContent = hasEmptySlot ? 'INS DECK +' : 'BENUTZEN';
            useBtn.className = 'py-2.5 px-3 rounded-2xl bg-gradient-to-b from-sky-400 to-blue-600 hover:from-sky-300 hover:to-blue-500 border-b-4 border-blue-800 font-clash text-sm text-white flex flex-col items-center justify-center cursor-pointer active:translate-y-0.5 transition';
        }

        this.renderCardMasteryBox(cardId);
        document.getElementById('card-detail-modal').classList.remove('hidden');
    },

    getCardMasteryTiers() {
        return [
            { tier: 1, badge: '🥉', title: 'Bronze-Meister', playsReq: 5, winsReq: 0, gold: 500, gems: 0, rewardText: '+500 🪙' },
            { tier: 2, badge: '🥈', title: 'Silber-Meister', playsReq: 15, winsReq: 3, gold: 0, gems: 50, rewardText: '+50 💎' },
            { tier: 3, badge: '🥇', title: 'Gold-Meister', playsReq: 35, winsReq: 10, gold: 1500, gems: 150, rewardText: '+1.500 🪙 & +150 💎' }
        ];
    },

    getCardMastery(cardId) {
        if (!this.cardMastery || typeof this.cardMastery !== 'object') {
            this.cardMastery = {};
        }
        if (!this.cardMastery[cardId]) {
            this.cardMastery[cardId] = { plays: 0, wins: 0, claimedTier: 0 };
        }
        return this.cardMastery[cardId];
    },

    recordCardMasteryPlay(cardId) {
        if (!cardId) return;
        const m = this.getCardMastery(cardId);
        m.plays = (m.plays || 0) + 1;
    },

    recordCardMasteryWin(cardIds = []) {
        const unique = new Set(Array.isArray(cardIds) ? cardIds : []);
        for (const id of unique) {
            if (!id) continue;
            const m = this.getCardMastery(id);
            m.wins = (m.wins || 0) + 1;
        }
    },

    renderCardMasteryBox(cardId) {
        const box = document.getElementById('cd-mastery-box');
        if (!box) return;
        const m = this.getCardMastery(cardId);
        const tiers = this.getCardMasteryTiers();
        const nextTier = tiers.find(t => t.tier === (m.claimedTier || 0) + 1) || null;

        if (!nextTier) {
            box.innerHTML = `
                <div class="rounded-2xl bg-gradient-to-r from-amber-900/70 via-yellow-800/50 to-amber-900/70 border border-yellow-300/70 px-3 py-2 flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2">
                        <span class="text-xl">🥇</span>
                        <div>
                            <div class="font-clash text-xs text-yellow-200">KARTEN-MEISTERUNG MAX!</div>
                            <div class="text-[10px] font-bold text-amber-100">${m.plays}× gespielt • ${m.wins} Siege</div>
                        </div>
                    </div>
                    <span class="px-2 py-1 rounded-lg bg-emerald-600/80 font-clash text-[10px] text-white">✓ MAX</span>
                </div>
            `;
            return;
        }

        const playsPct = Math.min(1, (m.plays || 0) / nextTier.playsReq);
        const winsPct = nextTier.winsReq > 0 ? Math.min(1, (m.wins || 0) / nextTier.winsReq) : 1;
        const overallPct = Math.round(((playsPct + winsPct) / 2) * 100);
        const ready = (m.plays || 0) >= nextTier.playsReq && (m.wins || 0) >= nextTier.winsReq;

        box.innerHTML = `
            <div class="rounded-2xl bg-slate-900/90 border ${ready ? 'border-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.3)]' : 'border-purple-400/40'} p-2.5 flex flex-col gap-1.5">
                <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-1.5">
                        <span class="text-base">${nextTier.badge}</span>
                        <span class="font-clash text-xs text-purple-200">MEISTERUNG • ${nextTier.title}</span>
                    </div>
                    <span class="text-[10px] font-black text-amber-300">${nextTier.rewardText}</span>
                </div>
                <div class="flex items-center justify-between text-[10px] font-bold text-slate-300">
                    <span>Gespielt: ${Math.min(m.plays || 0, nextTier.playsReq)}/${nextTier.playsReq}${nextTier.winsReq > 0 ? ` • Siege: ${Math.min(m.wins || 0, nextTier.winsReq)}/${nextTier.winsReq}` : ''}</span>
                    <span>${overallPct}%</span>
                </div>
                <div class="w-full h-2 bg-slate-950 rounded-full overflow-hidden border border-white/10">
                    <div class="h-full ${ready ? 'bg-gradient-to-r from-emerald-400 to-amber-300' : 'bg-gradient-to-r from-purple-500 to-sky-400'}" style="width:${overallPct}%"></div>
                </div>
                ${ready ? `
                    <button type="button" onclick="game.claimCardMasteryReward('${cardId}')" class="w-full py-1.5 mt-0.5 rounded-xl bg-gradient-to-b from-emerald-400 to-green-600 hover:from-emerald-300 hover:to-green-500 border-b-2 border-green-800 font-clash text-xs text-white cursor-pointer animate-pulse">
                        MEISTERUNG ABHOLEN (${nextTier.rewardText}) 🎁
                    </button>
                ` : ''}
            </div>
        `;
    },

    claimCardMasteryReward(cardId) {
        const m = this.getCardMastery(cardId);
        const tiers = this.getCardMasteryTiers();
        const nextTier = tiers.find(t => t.tier === (m.claimedTier || 0) + 1);
        if (!nextTier) return false;
        if ((m.plays || 0) < nextTier.playsReq || (m.wins || 0) < nextTier.winsReq) {
            sfx.playError();
            return false;
        }

        m.claimedTier = nextTier.tier;
        if (nextTier.gold > 0) this.gold += nextTier.gold;
        if (nextTier.gems > 0) this.gems += nextTier.gems;
        this.kingXp += nextTier.tier * 20;

        sfx.playTowerDestroy();
        const card = CARD_DEFS.find(c => c.id === cardId);
        this.showToast(`${nextTier.badge} ${card ? card.name : 'Karte'} ${nextTier.title}: ${nextTier.rewardText}! 🎉`);
        this.renderCardMasteryBox(cardId);
        this.renderLobbyDeckBuilder();
        this.updateLobbyUI();
        if (typeof window.saveGameData === 'function') window.saveGameData();
        return true;
    },

    closeCardDetail() {
        document.getElementById('card-detail-modal').classList.add('hidden');
        this.inspectedCardId = null;
    },

    upgradeInspectedCard() {
        if (!this.inspectedCardId) return;
        const card = CARD_DEFS.find(c => c.id === this.inspectedCardId);
        const prog = this.getCardProg(this.inspectedCardId);
        if (prog.level >= MAX_CARD_LEVEL) {
            sfx.playError();
            this.showToast(`👑 ${card.name} ist bereits auf MAX Level ${MAX_CARD_LEVEL}!`);
            return;
        }
        const req = this.getUpgradeRequirement(prog.level);

        if (prog.count < req.cardsNeeded) {
            sfx.playError();
            this.showToast(`Nicht genug ${card.name}-Karten!`);
            return;
        }
        if (this.gold < req.goldNeeded) {
            sfx.playError();
            this.showToast(`Nicht genug Gold (${req.goldNeeded.toLocaleString('de-DE')} 🪙 benötigt)!`);
            return;
        }

        const prevKingLv = typeof this.getKingLevel === 'function' ? this.getKingLevel() : 1;
        const prevTowerLv = typeof this.getTowerPowerLevel === 'function' ? this.getTowerPowerLevel() : 1;

        prog.count -= req.cardsNeeded;
        this.gold -= req.goldNeeded;
        prog.level += 1;
        const xpGain = getCardUpgradeXp(prog.level);
        this.kingXp = (this.kingXp || 0) + xpGain;

        const newKingLv = typeof this.getKingLevel === 'function' ? this.getKingLevel() : prevKingLv;
        const newTowerLv = typeof this.getTowerPowerLevel === 'function' ? this.getTowerPowerLevel() : prevTowerLv;

        sfx.playTowerDestroy();
        if (newTowerLv > prevTowerLv) {
            this.showToast(`🏰 ${card.name} Lv.${prog.level} (+${xpGain} XP) • TURM-KRAFT LV.${newTowerLv} FREIGESCHALTET! 👑`);
        } else if (newKingLv > prevKingLv) {
            this.showToast(`👑 ${card.name} Lv.${prog.level} (+${xpGain} XP) • Königs-Level ${newKingLv} erreicht!`);
        } else {
            this.showToast(`${card.name} auf Level ${prog.level} verbessert! (+${xpGain} 👑 XP) ⬆️`);
        }
        this.openCardDetail(this.inspectedCardId);
        this.renderLobbyDeckBuilder();
        this.updateLobbyUI();
        if (typeof window.saveGameData === 'function') window.saveGameData();
    },

    useInspectedCard() {
        if (!this.inspectedCardId) return;
        this.ensureDeckSlots();
        const cardId = this.inspectedCardId;
        const card = CARD_DEFS.find(c => c.id === cardId);
        const existingIdx = this.selectedDeckIds.indexOf(cardId);

        // 1. Card is already in deck -> REMOVE it, leaving an empty slot!
        if (existingIdx !== -1) {
            this.selectedDeckIds[existingIdx] = null;
            this.deckSlots[this.activeDeckSlot] = this.selectedDeckIds;
            this.pendingEquipCardId = null;
            this.closeCardDetail();
            this.renderLobbyDeckBuilder();
            this.updateLobbyUI();
            this.showToast(`${card ? card.name : 'Karte'} aus Deck ${this.activeDeckSlot + 1} entfernt! ✕`);
            return;
        }

        // 2. Empty slot exists -> INSTANTLY drop the card straight into the first empty slot!
        const emptyIdx = this.selectedDeckIds.indexOf(null);
        if (emptyIdx !== -1) {
            this.selectedDeckIds[emptyIdx] = cardId;
            this.deckSlots[this.activeDeckSlot] = this.selectedDeckIds;
            this.pendingEquipCardId = null;
            this.closeCardDetail();
            this.renderLobbyDeckBuilder();
            this.updateLobbyUI();
            this.showToast(`${card ? card.name : 'Karte'} zu Deck ${this.activeDeckSlot + 1} hinzugefügt! ✅`);
            return;
        }

        // 3. All 8 slots full -> enter swap mode so user taps which card to replace
        this.pendingEquipCardId = cardId;
        this.closeCardDetail();
        this.renderLobbyDeckBuilder();
        this.showToast('Tippe oben auf eine Karte im Deck zum Ersetzen! 🔄');
    },
    });
}
