import { sfx } from './audio.js';
import { CARD_DEFS } from './cards.js';

export function attachProgressionMethods(ClashGame) {
    Object.assign(ClashGame.prototype, {
    awardVictoryChest() {
        const emptyIdx = this.chestSlots.findIndex(slot => slot === null);
        if (emptyIdx === -1) return false;
        const isGoldLucky = Math.random() < 0.35;
        this.chestSlots[emptyIdx] = isGoldLucky
            ? { name: 'Gold-Lucky-Box', icon: '✨', tier: 'gold_lucky' }
            : { name: 'Silber-Lucky-Box', icon: '🎲', tier: 'lucky' };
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
            return `
                <div onclick="game.openChestSlot(${idx})" class="h-20 rounded-xl bg-gradient-to-b from-purple-700 to-indigo-950 border-2 border-amber-300 shadow-lg flex flex-col items-center justify-center text-center p-1 cursor-pointer active:scale-95 transition animate-pulse">
                    <span class="text-2xl drop-shadow">${chest.icon}</span>
                    <span class="text-[9px] font-clash text-white leading-tight truncate w-full">${chest.name}</span>
                    <span class="mt-0.5 px-1.5 py-0.2 rounded bg-emerald-500 font-clash text-[8px] text-white">ÖFFNEN</span>
                </div>
            `;
        }).join('');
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
            1: { label: '1-STERN STUFE • GEWÖHNLICH', emblem: '❓', cubeBg: 'linear-gradient(135deg, #64748b 0%, #334155 100%)', border: '#94a3b8' },
            2: { label: '2-STERNE STUFE • SELTEN', emblem: '💠', cubeBg: 'linear-gradient(135deg, #f97316 0%, #9a3412 100%)', border: '#fdba74' },
            3: { label: '3-STERNE STUFE • EPISCH', emblem: '🔮', cubeBg: 'linear-gradient(135deg, #c084fc 0%, #6b21a8 100%)', border: '#f0abfc' },
            4: { label: '4-STERNE STUFE • LEGENDÄR', emblem: '🌟', cubeBg: 'linear-gradient(135deg, #2dd4bf 0%, #0f766e 100%)', border: '#99f6e4' },
            5: { label: '5-STERNE STUFE • CHAMPION JACKPOT!', emblem: '👑', cubeBg: 'linear-gradient(135deg, #fde047 0%, #e11d48 55%, #7e22ce 100%)', border: '#fef08a' }
        };
        return map[stars] || map[1];
    },

    buildSingleLuckyReward(stars) {
        const roll = Math.random();
        const randomCard = CARD_DEFS[Math.floor(Math.random() * CARD_DEFS.length)];

        if (stars === 1) {
            if (roll < 0.5) return { icon: '🪙', amount: '+120 Gold', name: '1⭐ Gold-Beutel', type: 'gold', val: 120 };
            return { icon: randomCard.icon, amount: `x5 ${randomCard.name}`, name: '1⭐ Karten-Paket', type: 'card', cardId: randomCard.id, val: 5 };
        }
        if (stars === 2) {
            if (roll < 0.45) return { icon: '🪙', amount: '+350 Gold', name: '2⭐ Schatzkiste', type: 'gold', val: 350 };
            if (roll < 0.7) return { icon: '💎', amount: '+8 Juwelen', name: '2⭐ Edelstein-Beutel', type: 'gems', val: 8 };
            return { icon: randomCard.icon, amount: `x15 ${randomCard.name}`, name: '2⭐ Karten-Stapel', type: 'card', cardId: randomCard.id, val: 15 };
        }
        if (stars === 3) {
            if (roll < 0.4) return { icon: '🪙', amount: '+1.000 Gold', name: '3⭐ Epischer Goldschatz', type: 'gold', val: 1000 };
            if (roll < 0.7) return { icon: '💎', amount: '+22 Juwelen', name: '3⭐ Epische Juwelen', type: 'gems', val: 22 };
            return { icon: randomCard.icon, amount: `x40 ${randomCard.name}`, name: '3⭐ Episches Kartenpaket', type: 'card', cardId: randomCard.id, val: 40 };
        }
        if (stars === 4) {
            if (roll < 0.4) return { icon: '🪙', amount: '+2.800 Gold', name: '4⭐ Legendärer Tresor', type: 'gold', val: 2800 };
            if (roll < 0.7) return { icon: '💎', amount: '+55 Juwelen', name: '4⭐ Legendäre Juwelen', type: 'gems', val: 55 };
            return { icon: randomCard.icon, amount: `x100 ${randomCard.name}`, name: '4⭐ Legendäres Kartenpaket', type: 'card', cardId: randomCard.id, val: 100 };
        }
        if (roll < 0.35) return { icon: '🪙', amount: '+7.500 Gold', name: '5⭐ CHAMPION JACKPOT!', type: 'gold', val: 7500 };
        if (roll < 0.7) return { icon: '💎', amount: '+150 Juwelen', name: '5⭐ CHAMPION JUWELEN!', type: 'gems', val: 150 };
        return { icon: randomCard.icon, amount: `x250 ${randomCard.name}`, name: '5⭐ CHAMPION MEGA-KARTEN!', type: 'card', cardId: randomCard.id, val: 250 };
    },

    triggerChestModal(chest) {
        let initialStars = 1;
        if (chest.tier === 'giant') initialStars = 2;
        if (chest.tier === 'magic') initialStars = 3;
        if (chest.tier === 'legendary_king') initialStars = 4;

        this.openingChest = {
            name: chest.name,
            tier: chest.tier || 'lucky',
            tapsLeft: 4,
            stars: initialStars,
            revealed: false,
            reward: null
        };

        document.getElementById('chest-modal-title').textContent = chest.name.toUpperCase();
        document.getElementById('chest-reward-display').classList.add('hidden');
        document.getElementById('chest-reward-display').classList.remove('flex');
        document.getElementById('chest-visual').classList.remove('hidden');
        document.getElementById('chest-remaining-badge').classList.remove('hidden');
        this.renderChestUpgradeState();

        document.getElementById('chest-open-modal').classList.remove('hidden');
    },

    renderChestUpgradeState() {
        const oc = this.openingChest;
        if (!oc) return;
        const meta = this.getStarLevelMeta(oc.stars);

        const starsRow = document.getElementById('chest-stars-row');
        starsRow.innerHTML = [1, 2, 3, 4, 5].map(s =>
            `<span class="${s <= oc.stars ? 'scale-110 drop-shadow-[0_0_8px_#fde047]' : 'opacity-25'} transition-all">⭐</span>`
        ).join('');

        const banner = document.getElementById('chest-rarity-banner');
        banner.textContent = meta.label;
        banner.style.borderColor = meta.border;

        const cube = document.getElementById('chest-visual');
        cube.style.background = meta.cubeBg;
        cube.style.borderColor = meta.border;
        document.getElementById('chest-cube-emblem').textContent = meta.emblem;

        document.getElementById('chest-remaining-badge').textContent = oc.tapsLeft;
        document.getElementById('chest-modal-hint').textContent = oc.tapsLeft > 0
            ? `TIPPE ${oc.tapsLeft}x ZUM VERBESSERN!`
            : 'TIPPE ZUM EINSAMMELN!';
    },

    tapOpenChest() {
        if (!this.openingChest) return;
        const oc = this.openingChest;
        const visual = document.getElementById('chest-visual');
        visual.classList.remove('animate-chest-shake');
        void visual.offsetWidth;
        visual.classList.add('animate-chest-shake');

        if (oc.tapsLeft > 0) {
            oc.tapsLeft--;
            let upgradeChance = 0.42;
            if (oc.tier === 'gold_lucky') upgradeChance = 0.55;
            if (oc.tier === 'giant') upgradeChance = 0.62;
            if (oc.tier === 'magic') upgradeChance = 0.68;
            if (oc.tier === 'legendary_king') upgradeChance = 0.78;

            if (oc.stars < 5 && Math.random() < upgradeChance) {
                oc.stars++;
                sfx.playTowerDestroy();
            } else {
                sfx.playDeploy();
            }
            this.renderChestUpgradeState();

            if (oc.tapsLeft === 0) {
                oc.revealed = true;
                oc.reward = this.buildSingleLuckyReward(oc.stars);
                if (oc.reward.type === 'gold') this.gold += oc.reward.val;
                if (oc.reward.type === 'gems') this.gems += oc.reward.val;
                if (oc.reward.type === 'card' && oc.reward.cardId) {
                    const prog = this.getCardProg(oc.reward.cardId);
                    prog.count += oc.reward.val;
                }

                visual.classList.add('hidden');
                document.getElementById('chest-remaining-badge').classList.add('hidden');
                const rewardBox = document.getElementById('chest-reward-display');
                rewardBox.classList.remove('hidden');
                rewardBox.classList.add('flex');
                document.getElementById('reward-item-icon').textContent = oc.reward.icon;
                document.getElementById('reward-item-amount').textContent = oc.reward.amount;
                document.getElementById('reward-item-name').textContent = oc.reward.name;
            }
            return;
        }

        document.getElementById('chest-open-modal').classList.add('hidden');
        this.openingChest = null;
        this.renderLobbyDeckBuilder();
        this.updateLobbyUI();
    },

    getPassTiers() {
        const tiers = [];
        let cumulativeCrowns = 0;
        for (let t = 1; t <= 30; t++) {
            const crownsNeeded = Math.min(15, 3 + Math.floor((t - 1) * 0.45));
            cumulativeCrowns += crownsNeeded;

            let reward;
            if (t === 30) {
                reward = { icon: '👑', title: 'Mega-Königsbox (4⭐–5⭐)', desc: 'Finale Hauptbelohnung!', type: 'chest', tier: 'legendary_king' };
            } else if (t % 5 === 0) {
                const jokerAmt = 8 + Math.floor(t / 5) * 6;
                reward = { icon: '🃏', title: `${jokerAmt}x Karten-Joker`, desc: 'Sofort auf beliebige Karte anwenden!', type: 'joker', val: jokerAmt };
            } else if (t % 3 === 0) {
                const chestTier = t >= 20 ? 'magic' : (t >= 10 ? 'gold_lucky' : 'lucky');
                const chestLabel = t >= 20 ? 'Magie-Glücksbox' : (t >= 10 ? 'Gold-Lucky-Box' : 'Silber-Lucky-Box');
                reward = { icon: t >= 20 ? '🔮' : '🎲', title: chestLabel, desc: '4x Tippen für 1⭐ bis 5⭐!', type: 'chest', tier: chestTier };
            } else if (t % 2 === 0) {
                const goldAmt = 150 + t * 45;
                reward = { icon: '🪙', title: `${goldAmt.toLocaleString('de-DE')} Gold`, desc: 'Für Karten-Upgrades & Shop', type: 'gold', val: goldAmt };
            } else {
                const gemAmt = 5 + Math.floor(t * 0.8);
                reward = { icon: '💎', title: `${gemAmt} Juwelen`, desc: 'Seltene Edelsteine', type: 'gems', val: gemAmt };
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

            let actionBtn = '';
            if (claimed) {
                actionBtn = `<span class="px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-600 font-clash text-xs text-emerald-400">ABGEHOLT ✓</span>`;
            } else if (unlocked) {
                actionBtn = `<button onclick="game.claimPassTier(${item.tier})" class="px-3.5 py-2 rounded-xl bg-gradient-to-b from-emerald-400 to-green-600 hover:from-emerald-300 hover:to-green-500 border-b-4 border-green-800 font-clash text-xs text-white animate-bounce cursor-pointer">EINSAMMELN</button>`;
            } else {
                actionBtn = `<span class="px-2.5 py-1 rounded-xl bg-slate-950/80 border border-white/10 font-clash text-xs text-slate-400">🔒 ${item.cumulativeCrowns} 👑</span>`;
            }

            return `
                <div class="rounded-2xl p-2.5 border-2 ${isFinal ? 'bg-gradient-to-r from-amber-900/90 via-rose-900/80 to-purple-900/90 border-yellow-300' : (unlocked && !claimed ? 'bg-slate-800/95 border-amber-400' : 'bg-slate-900/85 border-slate-700')} flex items-center justify-between gap-2.5">
                    <div class="flex items-center gap-2.5">
                        <div class="w-9 h-9 rounded-xl ${unlocked ? 'bg-amber-400 text-amber-950' : 'bg-slate-800 text-slate-300'} border border-white/30 font-clash text-sm flex items-center justify-center shrink-0" style="${unlocked ? 'text-shadow:none;' : ''}">
                            ${item.tier}
                        </div>
                        <div class="w-11 h-11 rounded-xl bg-slate-950/80 border border-amber-300/40 flex items-center justify-center text-2xl shrink-0">
                            ${item.reward.icon}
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

        const kingLvl = 1 + Math.floor(this.kingXp / 100);
        const lvlEl = document.getElementById('hud-level');
        const xpFillEl = document.getElementById('hud-xp-fill');
        if (lvlEl) lvlEl.textContent = kingLvl;
        if (xpFillEl) xpFillEl.style.width = `${Math.max(8, this.kingXp % 100)}%`;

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

        const arenaNum = 1 + Math.floor(this.trophies / 300);
        const arenaNames = ['Koboldstadion', 'Knochengrube', 'Barbarenschüssel', 'P.E.K.K.A-Spielplatz', 'Zaubertal', 'Königliche Arena'];
        const arenaTitle = arenaNames[Math.min(arenaNames.length - 1, arenaNum - 1)];
        const arenaEl = document.getElementById('lobby-arena-name');
        if (arenaEl) arenaEl.textContent = `Arena ${arenaNum} • ${arenaTitle}`;
        const barEl = document.getElementById('lobby-trophy-bar');
        if (barEl) barEl.style.width = `${Math.max(4, ((this.trophies % 300) / 300) * 100)}%`;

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
    },

    getTrophyRoadMilestones() {
        return [
            { trophies: 30, arena: 'Arena 1 • Koboldstadion', icon: '🪙', title: '200 Gold', type: 'gold', val: 200 },
            { trophies: 60, arena: 'Arena 1 • Koboldstadion', icon: '🎲', title: 'Silber-Lucky-Box', type: 'chest', tier: 'lucky' },
            { trophies: 100, arena: 'Arena 1 • Koboldstadion', icon: '🃏', title: '10x Karten-Joker', type: 'joker', val: 10 },
            { trophies: 150, arena: 'Arena 1 • Koboldstadion', icon: '💎', title: '15 Juwelen', type: 'gems', val: 15 },
            { trophies: 220, arena: 'Arena 1 • Koboldstadion', icon: '✨', title: 'Gold-Lucky-Box', type: 'chest', tier: 'gold_lucky' },
            { trophies: 300, arena: 'Arena 2 • Knochengrube', icon: '🪙', title: '500 Gold', type: 'gold', val: 500 },
            { trophies: 400, arena: 'Arena 2 • Knochengrube', icon: '🃏', title: '20x Karten-Joker', type: 'joker', val: 20 },
            { trophies: 500, arena: 'Arena 2 • Knochengrube', icon: '📦', title: 'Riesen-Glücksbox', type: 'chest', tier: 'giant' },
            { trophies: 600, arena: 'Arena 3 • Barbarenschüssel', icon: '💎', title: '30 Juwelen', type: 'gems', val: 30 },
            { trophies: 750, arena: 'Arena 3 • Barbarenschüssel', icon: '🪙', title: '1.000 Gold', type: 'gold', val: 1000 },
            { trophies: 900, arena: 'Arena 4 • P.E.K.K.A-Spielplatz', icon: '🔮', title: 'Magie-Glücksbox', type: 'chest', tier: 'magic' },
            { trophies: 1050, arena: 'Arena 4 • P.E.K.K.A-Spielplatz', icon: '🃏', title: '40x Karten-Joker', type: 'joker', val: 40 },
            { trophies: 1200, arena: 'Arena 5 • Zaubertal', icon: '🪙', title: '2.000 Gold', type: 'gold', val: 2000 },
            { trophies: 1350, arena: 'Arena 5 • Zaubertal', icon: '💎', title: '50 Juwelen', type: 'gems', val: 50 },
            { trophies: 1500, arena: 'Arena 6 • Königliche Arena', icon: '👑', title: 'Legendäre Königs-Box', type: 'chest', tier: 'legendary_king' },
            { trophies: 1800, arena: 'Arena 6 • Königliche Arena', icon: '🃏', title: '75x Karten-Joker', type: 'joker', val: 75 },
            { trophies: 2100, arena: 'Arena 6 • Königliche Arena', icon: '🪙', title: '4.000 Gold', type: 'gold', val: 4000 },
            { trophies: 2500, arena: 'Arena 6 • Königliche Arena', icon: '👑', title: 'Champion-Königsbox', type: 'chest', tier: 'legendary_king' }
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
                            ${m.icon}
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
        if (!this.cardProgress[cardId]) {
            this.cardProgress[cardId] = { level: 1, count: 0 };
        }
        return this.cardProgress[cardId];
    },

    getUpgradeRequirement(level) {
        const cardsNeeded = Math.min(400, Math.pow(2, level));
        const goldNeeded = level * level * 50;
        return { cardsNeeded, goldNeeded };
    },

    getStatMultiplier(level) {
        return Math.pow(1.10, level - 1);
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
        const mult = this.getStatMultiplier(prog.level);
        const nextMult = this.getStatMultiplier(prog.level + 1);
        const canUpgrade = prog.count >= req.cardsNeeded && this.gold >= req.goldNeeded;
        const hasEnoughCards = prog.count >= req.cardsNeeded;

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
        document.getElementById('cd-level-badge').textContent = `Level ${prog.level}`;

        const frame = document.getElementById('cd-card-frame');
        frame.className = `w-20 h-24 rounded-2xl border-2 rarity-${card.rarity} flex flex-col items-center justify-between p-1.5 relative shrink-0 shadow-lg`;

        document.getElementById('cd-progress-text').textContent = `${prog.count} / ${req.cardsNeeded}`;
        const pct = Math.min(100, Math.round((prog.count / req.cardsNeeded) * 100));
        document.getElementById('cd-progress-fill').style.width = `${pct}%`;

        const hint = document.getElementById('cd-upgrade-hint');
        if (canUpgrade) {
            hint.textContent = 'Bereit zum Verbessern! ⬆️';
            hint.className = 'text-[11px] font-bold text-emerald-300 mt-1.5';
        } else if (hasEnoughCards) {
            hint.textContent = `Noch ${req.goldNeeded - this.gold} Gold nötig!`;
            hint.className = 'text-[11px] font-bold text-amber-300 mt-1.5';
        } else {
            hint.textContent = `Noch ${req.cardsNeeded - prog.count} Karten nötig`;
            hint.className = 'text-[11px] font-bold text-slate-300 mt-1.5';
        }

        const stats = [];
        if (card.hp) {
            const curHp = Math.round(card.hp * mult);
            const bonusHp = Math.round(card.hp * nextMult) - curHp;
            stats.push({ icon: '❤️', label: 'Trefferpunkte', val: `${curHp}`, bonus: `+${bonusHp}` });
        }
        if (card.dmg) {
            const curDmg = Math.round(card.dmg * mult);
            const bonusDmg = Math.round(card.dmg * nextMult) - curDmg;
            stats.push({ icon: '⚔️', label: 'Schaden', val: `${curDmg}`, bonus: `+${bonusDmg}` });
        }
        if (card.dmg && card.hitSpeed) {
            const dps = Math.round((card.dmg * mult) / card.hitSpeed);
            stats.push({ icon: '💥', label: 'Schaden/Sek.', val: `${dps}`, bonus: '' });
        }
        if (card.towerDmg) {
            const curTd = Math.round(card.towerDmg * mult);
            const bonusTd = Math.round(card.towerDmg * nextMult) - curTd;
            stats.push({ icon: '🏰', label: 'Turmschaden', val: `${curTd}`, bonus: `+${bonusTd}` });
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
        document.getElementById('cd-upgrade-cost').textContent = `${req.goldNeeded.toLocaleString('de-DE')} 🪙`;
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

        document.getElementById('card-detail-modal').classList.remove('hidden');
    },

    closeCardDetail() {
        document.getElementById('card-detail-modal').classList.add('hidden');
        this.inspectedCardId = null;
    },

    upgradeInspectedCard() {
        if (!this.inspectedCardId) return;
        const card = CARD_DEFS.find(c => c.id === this.inspectedCardId);
        const prog = this.getCardProg(this.inspectedCardId);
        const req = this.getUpgradeRequirement(prog.level);

        if (prog.count < req.cardsNeeded) {
            sfx.playError();
            this.showToast(`Nicht genug ${card.name}-Karten!`);
            return;
        }
        if (this.gold < req.goldNeeded) {
            sfx.playError();
            this.showToast(`Nicht genug Gold (${req.goldNeeded} 🪙 benötigt)!`);
            return;
        }

        prog.count -= req.cardsNeeded;
        this.gold -= req.goldNeeded;
        prog.level += 1;
        this.kingXp += prog.level * 15;

        sfx.playTowerDestroy();
        this.showToast(`${card.name} auf Level ${prog.level} verbessert! ⬆️`);
        this.openCardDetail(this.inspectedCardId);
        this.renderLobbyDeckBuilder();
        this.updateLobbyUI();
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
