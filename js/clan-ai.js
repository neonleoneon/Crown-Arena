// --- LIVING CLAN AI BRAIN (Multi-Personality German Clash Royale Clanmates) ---
// Powers natural Q&A, real 70-card & deck analysis, member-to-member random dialogs,
// whole-clan questions, direct @name addressing, and seamless fallback when no Gemini API key is set.

import { CARD_DEFS } from './cards.js';

const HEAVY_INSULTS = [
    'hurensohn', 'arschloch', 'fick', 'bastard', 'missgeburt', 'spast',
    'idiot', 'opfer', 'halt die fresse', 'schnauze', 'dumm', 'noob',
    'lappen', 'kack', 'scheiß', 'schwanz', 'wichser', 'loser', 'schlecht'
];

const WIN_CONDITION_IDS = new Set([
    'hogrider', 'golem', 'giant', 'royalgiant', 'balloon', 'lavahound', 'goblinbarrel',
    'miner', 'graveyard', 'xbow', 'mortar', 'ramrider', 'wallbreakers', 'goblingiant', 'sparky'
]);

const SPELL_TYPES = new Set([
    'spell', 'spell_zap', 'spell_log', 'spell_barrel', 'spell_poison',
    'spell_graveyard', 'spell_freeze', 'spell_tornado', 'spell_lightning'
]);

const MEMBER_PROFILES = {
    leader: {
        style: 'ruhig, erfahren, hilfsbereit & strategisch',
        favCards: ['Ritter', 'Feuerball', 'Tunnelgräber', 'P.E.K.K.A'],
        age: '22',
        city: 'München'
    },
    strict_co: {
        style: 'direkt, ehrgeizig, achtet auf Aktivität & starke Decks',
        favCards: ['Elektro-Magier', 'X-Bogen', 'Kampfholz', 'Tesla'],
        age: '19',
        city: 'Hamburg'
    },
    chill: {
        style: 'entspannt, locker, liebt schnelle Cycle-Decks',
        favCards: ['Schweinereiter', 'Eisgeist', 'Skelette', 'Kanone'],
        age: '17',
        city: 'Köln'
    },
    salty: {
        style: 'leicht gereizt nach Niederlagen, emotional, aber im Kern loyal',
        favCards: ['P.E.K.K.A', 'Megaritter', 'Funki', 'Rakete'],
        age: '16',
        city: 'Berlin'
    },
    cocky: {
        style: 'selbstbewusst, liebt 1v1-Herausforderungen & kleine Sticheleien',
        favCards: ['Prinz', 'Dunkler Prinz', 'Holzfäller', 'Ballon'],
        age: '18',
        city: 'Frankfurt'
    },
    friendly: {
        style: 'herzlich, optimistisch, spendet ständig & feuert alle an',
        favCards: ['Prinzessin', 'Drachenbaby', 'Walküre', 'Heilgeist'],
        age: '17',
        city: 'Wien'
    },
    helpful: {
        style: 'hilfsbereit, neugierig, probiert gern neue Karten aus',
        favCards: ['Koboldriese', 'Königsgeist', 'Eisgolem', 'Mauerbrecher'],
        age: '15',
        city: 'Stuttgart'
    }
};

function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
}

function getProfile(bot) {
    return MEMBER_PROFILES[bot?.mood] || MEMBER_PROFILES.friendly;
}

function findMentionedCard(lower) {
    // Match longer card names first so "Koboldriese" beats "Riese", "Eisgolem" beats "Golem", etc.
    const sorted = [...CARD_DEFS].sort((a, b) => b.name.length - a.name.length);
    for (const c of sorted) {
        const cname = c.name.toLowerCase();
        if (lower.includes(cname) || lower.includes(c.id)) return c;
    }
    // Common German/English aliases players type in chat
    const aliases = {
        'mega knight': 'megaknight',
        'megaknight': 'megaknight',
        'mk': 'megaknight',
        'hog': 'hogrider',
        'pekka': 'pekka',
        'mini pekka': 'minipekka',
        'ewiz': 'ewiz',
        'e-wiz': 'ewiz',
        'log': 'thelog',
        'skarmy': 'skarmy',
        'skeleton': 'skeletons',
        'skelett': 'skeletons',
        'barbs': 'barbarians',
        'ghost': 'royalghost',
        'rg': 'royalgiant',
        'xbow': 'xbow',
        'inferno': 'infernotower',
        'freeze': 'freeze',
        'rage': 'lumberjack',
        'lumber': 'lumberjack',
        'miner': 'miner',
        'wb': 'wallbreakers',
        'goblin giant': 'goblingiant',
        'ice golem': 'icegolem',
        'ice spirit': 'icespirit',
        'e-spirit': 'electrospirit',
        'heal spirit': 'healspirit',
        'fire spirit': 'firespirit'
    };
    for (const [alias, id] of Object.entries(aliases)) {
        const re = new RegExp(`(^|[^a-zäöüß])${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-zäöüß]|$)`, 'i');
        if (re.test(lower)) {
            return CARD_DEFS.find(c => c.id === id) || null;
        }
    }
    return null;
}

function findAddressedBot(lower, bots) {
    for (const b of bots) {
        const full = b.name.toLowerCase();
        if (lower.includes(full)) return b;
        // Match significant name tokens like "Yoda", "Julian", "Lukas", "Mia", "Kira", "Tobi", "Lena", "Ben", "Lisa"
        const tokens = full.split(/[_\s-]+/).filter(t => t.length >= 3 && t !== 'xx' && t !== 'cr' && t !== 'vize' && t !== 'king' && t !== 'lord' && t !== 'meister');
        for (const tok of tokens) {
            if (lower.includes(tok)) return b;
        }
    }
    return null;
}

function analyzePlayerDeck(selectedDeckIds) {
    const cards = (selectedDeckIds || []).map(id => CARD_DEFS.find(c => c.id === id)).filter(Boolean);
    if (cards.length === 0) {
        return { avgElixir: '3.8', cards: [], hasWinCon: false, hasSpell: false, airCount: 0, cheapest: null, heaviest: null };
    }
    const avg = (cards.reduce((s, c) => s + (c.cost || 3), 0) / cards.length).toFixed(1);
    const winCons = cards.filter(c => WIN_CONDITION_IDS.has(c.id));
    const spells = cards.filter(c => SPELL_TYPES.has(c.type));
    const airDef = cards.filter(c => c.targetType === 'all' && c.type !== 'spell');
    const sortedCost = [...cards].sort((a, b) => a.cost - b.cost);
    return {
        avgElixir: avg,
        cards,
        winCons,
        spells,
        airCount: airDef.length,
        cheapest: sortedCost[0],
        heaviest: sortedCost[sortedCost.length - 1]
    };
}

function suggestCounterForCard(card) {
    if (!card) return 'Ritter oder Kanone';
    if (card.flying) return 'Musketierin, Tesla, Bogenschützen oder Elektrodrache';
    if (card.hp >= 3000) return 'Infernoturm, Infernodrache oder P.E.K.K.A';
    if (card.count >= 5) return 'Kampfholz, Pfeile, Walküre oder Knall';
    if (card.id === 'megaknight') return 'P.E.K.K.A, Mini-P.E.K.K.A oder Ritter in der Mitte + Prinzessinnenturm';
    if (card.id === 'hogrider' || card.id === 'ramrider') return 'Kanone, Tesla oder Tornado zum Königsturm';
    if (card.id === 'sparky') return 'Elektro-Magier, Elektrogeist, Knall oder Rakete';
    if (card.id === 'royalghost') return 'Ritter, Walküre oder Eisgolem zum Ablenken';
    if (card.id === 'xbow' || card.id === 'mortar') return 'Rakete, Riese, Golem oder Erdbeben/Feuerball';
    if (card.id === 'goblinbarrel') return 'Kampfholz, Pfeile oder Knall im perfekten Timing';
    if (card.type === 'building') return 'Feuerball, Rakete, Gift oder Schweinereiter';
    return 'Ritter, Walküre oder Skelette zum Kiten';
}

function describeCardFact(card) {
    if (SPELL_TYPES.has(card.type)) {
        const dmgTxt = card.dmg ? `macht ${card.dmg} Schaden` : 'hat einen starken Arena-Effekt';
        return `${card.name} kostet ${card.cost} Elixier und ${dmgTxt} (Radius ${card.radius || 3.0}).`;
    }
    const extras = [];
    if (card.flying) extras.push('fliegt');
    if (card.count > 1) extras.push(`spawnt ${card.count}x`);
    if (card.splash > 0 || card.meleeSplashRadius > 0) extras.push('Flächenschaden');
    if (card.canCharge) extras.push('Ansturm (2x Schaden)');
    if (card.stealthWhenIdle) extras.push('unsichtbar beim Schweben');
    if (card.deathSpawnId) extras.push('spawnt Einheiten beim Tod');
    if (card.deathBombDmg) extras.push(`Todesbombe (${card.deathBombDmg} DMG)`);
    if (card.freezeOnSuicide) extras.push(`friert ${card.freezeOnSuicide}s ein`);
    if (card.healOnSuicide) extras.push(`heilt +${card.healOnSuicide} HP`);
    const extraStr = extras.length ? ` (${extras.join(', ')})` : '';
    return `${card.name} kostet ${card.cost} Elixier, hat ${card.hp} HP und ${card.dmg} Schaden${extraStr}.`;
}

/**
 * Rich local Living Clan AI responder — answers player questions, reacts to @mentions,
 * analyzes decks & all 70 cards, handles whole-clan question follow-ups, and generates natural banter.
 */
export function generateLivingClanConversation(game, eventContext) {
    const me = game.getMyClanMember();
    const pName = game.playerName || '• NEON •';
    const bots = (game.clanMembers || []).filter(m => !m.isPlayer);
    if (bots.length === 0) return { replies: [], shouldKick: false };

    const rawMatch = eventContext.match(/geschrieben:\s*"([^"]+)"/i);
    const playerMsg = rawMatch ? rawMatch[1].trim() : eventContext;
    const lower = playerMsg.toLowerCase();

    const leaderOrCo = bots.find(m => m.role === 'Anführer' || m.role === 'Vize-Anführer') || bots[0];
    const friendlyBot = bots.find(m => m.mood === 'friendly' || m.mood === 'helpful' || m.mood === 'chill') || bots[bots.length - 1] || bots[0];
    const spicyBot = bots.find(m => m.mood === 'salty' || m.mood === 'cocky') || bots[Math.min(1, bots.length - 1)] || bots[0];
    const addressedBot = findAddressedBot(lower, bots);
    const primaryBot = addressedBot || pick(bots);
    const secondaryCandidates = bots.filter(b => b.id !== primaryBot.id);
    const secondaryBot = secondaryCandidates.length > 0 ? pick(secondaryCandidates) : primaryBot;

    const mentionedCard = findMentionedCard(lower);
    const deckInfo = analyzePlayerDeck(game.selectedDeckIds);
    const randomDeckCard = deckInfo.cards.length > 0 ? pick(deckInfo.cards) : CARD_DEFS[0];

    // 1. Insults / Provocations -> Warning first, Kick on repeat!
    const hasInsult = HEAVY_INSULTS.some(w => lower.includes(w));
    if (hasInsult && me.role !== 'Anführer') {
        if (game.clanWarnings === 0) {
            game.clanWarnings++;
            return {
                replies: [
                    {
                        sender: spicyBot.name,
                        text: pick([
                            `Ey ${pName}, pass mal auf wie du hier mit uns redest! 😠`,
                            `Was soll denn die Ansage ${pName}?! Komm mal runter!`
                        ])
                    },
                    {
                        sender: leaderOrCo.name,
                        text: `⚠️ Erste und letzte Warnung, ${pName}! Zügle deinen Ton im Clan-Chat, sonst fliegst du sofort raus!`
                    }
                ],
                shouldKick: false,
                kickReason: ''
            };
        }
        return {
            replies: [
                {
                    sender: leaderOrCo.name,
                    text: `Ich hab dich vorgewarnt, ${pName}! Respektlosigkeit dulden wir hier nicht – tschüss! 🚫`
                }
            ],
            shouldKick: true,
            kickReason: 'Wiederholte Beleidigungen und Provokationen trotz Verwarnung!'
        };
    }

    // 2. System events (promotions, demotions, kicks, match wins/losses, card requests)
    if (!rawMatch) {
        if (lower.includes('befördert')) {
            return {
                replies: [
                    { sender: friendlyBot.name, text: `Verdient! Glückwunsch zur Beförderung! 🎉👑` },
                    { sender: leaderOrCo.name, text: `Weiter so, starke Aktivität im Clan! 🛡️` }
                ],
                shouldKick: false
            };
        }
        if (lower.includes('degradiert') || lower.includes('geworfen')) {
            return {
                replies: [
                    { sender: spicyBot.name, text: `Oha, hier wird durchgegriffen 👀🔥` },
                    { sender: leaderOrCo.name, text: `Ordnung muss im Clan sein, Leute.` }
                ],
                shouldKick: false
            };
        }
        if (lower.includes('gewonnen')) {
            return {
                replies: [
                    { sender: friendlyBot.name, text: pick([`Starkes Match ${pName}! 🔥🏆`, `Sauber geholt ${pName}! Dein ${randomDeckCard.name} rasiert ja komplett! 💪`]) },
                    { sender: spicyBot.name, text: pick([`Nicht schlecht, aber gegen mein Deck hättest du es schwerer gehabt 😏⚔️`, `GG! Wie viele Kronen hast du geholt? 👑`]) }
                ],
                shouldKick: false
            };
        }
        if (lower.includes('verloren')) {
            return {
                replies: [
                    { sender: friendlyBot.name, text: `Kopf hoch ${pName}, nächste Runde holst du dir die Kronen zurück! 💪` },
                    { sender: primaryBot.name, text: `Passiert den Besten – willst du kurz ein 1v1 zum Warmwerden? ⚔️` }
                ],
                shouldKick: false
            };
        }
        if (lower.includes('karten-anfrage')) {
            return {
                replies: [
                    { sender: friendlyBot.name, text: `Hab deine Anfrage gesehen ${pName}, ich spende dir direkt was ich übrig hab! 🃏` }
                ],
                shouldKick: false
            };
        }
    }

    // 3. Check if player is answering an active whole-clan question from a clanmate!
    if (game.lastClanQuestion && (Date.now() - game.lastClanQuestion.ts) < 90000) {
        const q = game.lastClanQuestion;
        const asker = bots.find(b => b.name === q.asker) || primaryBot;
        game.lastClanQuestion = null;
        if (mentionedCard) {
            return {
                replies: [
                    {
                        sender: asker.name,
                        text: `Oh nice, ${mentionedCard.name}! ${pName}, da hast du echt Geschmack – ${describeCardFact(mentionedCard)} 🔥`
                    },
                    {
                        sender: secondaryBot.name,
                        text: `Stimmt, ${mentionedCard.name} feier ich auch richtig! Spielst du die Karte auch in deinem Main-Deck?`
                    }
                ],
                shouldKick: false
            };
        }
        if (q.topic === 'duel' && (lower.includes('ja') || lower.includes('ich') || lower.includes('klar') || lower.includes('gerne') || lower.includes('komm'))) {
            return {
                replies: [
                    { sender: asker.name, text: `Perfekt ${pName}! Drück oben auf „Testkampf (1v1)“, ich bin direkt startklar! ⚔️🔥` }
                ],
                shouldKick: false
            };
        }
        return {
            replies: [
                {
                    sender: asker.name,
                    text: pick([
                        `Gute Antwort ${pName}! Hätte ich fast genauso gesehen 😄👍`,
                        `Interessant ${pName}, probier ich nachher direkt mal aus! 🙌`,
                        `Haha genau das hab ich mir auch gedacht ${pName}! 🔥`
                    ])
                },
                {
                    sender: secondaryBot.name,
                    text: `Sehe ich ähnlich, guter Punkt ${pName}!`
                }
            ],
            shouldKick: false
        };
    }

    // 4. Direct Rank / Promotion / Leader Questions
    if (lower.includes('beförder') || lower.includes('ältester') || lower.includes('vize') || lower.includes('rang') || lower.includes('anführer')) {
        return {
            replies: [
                {
                    sender: leaderOrCo.name,
                    text: me.role === 'Anführer'
                        ? `Du bist doch selbst unser Anführer, ${pName}! 👑 Du kannst in der Mitgliederliste alle befördern oder kicken.`
                        : `Aktuell bist du ${me.role}, ${pName}. Bleib aktiv beim Spenden und in Testkämpfen, dann ist der nächste Rang drin! 🛡️`
                },
                {
                    sender: friendlyBot.name,
                    text: `Genau, fleißig Karten spenden kommt beim Chef immer gut an 😄🃏`
                }
            ],
            shouldKick: false
        };
    }

    // 5. Who is the best / trophies / leaderboard questions
    if (lower.includes('wer ist') && (lower.includes('beste') || lower.includes('stärkste') || lower.includes('meisten trophäen') || lower.includes('platz 1'))) {
        const sorted = [...game.clanMembers].sort((a, b) => b.trophies - a.trophies);
        const top = sorted[0];
        return {
            replies: [
                {
                    sender: primaryBot.name,
                    text: `Aktuell führt ${top.name} mit ${top.trophies.toLocaleString('de-DE')} 🏆 die Clan-Rangliste an!`
                },
                {
                    sender: spicyBot.name,
                    text: top.isPlayer
                        ? `Respekt ${pName}, aber ich hol dich noch ein! 😤🔥`
                        : `Aber warte ab, nächste Woche schnapp ich mir Platz 1! 😏`
                }
            ],
            shouldKick: false
        };
    }

    // 6. Specific Card Questions: Counters, Stats, Opinions!
    if (mentionedCard) {
        const isCounterQ = lower.includes('konter') || lower.includes('counter') || lower.includes('gegen') || lower.includes('stopp') || lower.includes('besieg') || lower.includes('abwehr') || lower.includes('nerv');
        const isStatQ = lower.includes('hp') || lower.includes('leben') || lower.includes('schaden') || lower.includes('dmg') || lower.includes('elixier') || lower.includes('kostet') || lower.includes('kann') || lower.includes('macht') || lower.includes('stats');

        if (isCounterQ) {
            return {
                replies: [
                    {
                        sender: addressedBot ? addressedBot.name : leaderOrCo.name,
                        text: `Gegen ${mentionedCard.name} hilft am besten: ${suggestCounterForCard(mentionedCard)}! 🧠🛡️`
                    },
                    {
                        sender: spicyBot.name,
                        text: `Ja man, ${mentionedCard.name} kann echt nervig sein, aber mit dem richtigen Timing machst du sogar Elixier-Plus! 🔥`
                    }
                ],
                shouldKick: false
            };
        }
        if (isStatQ) {
            return {
                replies: [
                    {
                        sender: addressedBot ? addressedBot.name : leaderOrCo.name,
                        text: `${describeCardFact(mentionedCard)} 📊`
                    },
                    {
                        sender: friendlyBot.name,
                        text: `Auf jeden Fall ne coole Karte – spielst du ${mentionedCard.name} gern, ${pName}?`
                    }
                ],
                shouldKick: false
            };
        }
        return {
            replies: [
                {
                    sender: primaryBot.name,
                    text: pick([
                        `${mentionedCard.name} (${mentionedCard.cost} Elixier) ist mega stark im aktuellen Meta! Vor allem zusammen mit nem kleinen Zauber 🔥`,
                        `Ich feier ${mentionedCard.name} total! ${describeCardFact(mentionedCard)}`,
                        `${mentionedCard.name} ist echt gefährlich, wenn der Gegner keinen guten Konter wie ${suggestCounterForCard(mentionedCard)} auf der Hand hat 😏`
                    ])
                },
                {
                    sender: secondaryBot.name,
                    text: pick([
                        `Stimmt! Hab ${mentionedCard.name} auch erst neulich hochgelevelt 💪`,
                        `Finde ich auch, wobei man gegen ${mentionedCard.name} mit ${suggestCounterForCard(mentionedCard)} gut klar kommt.`
                    ])
                }
            ],
            shouldKick: false
        };
    }

    // 7. Real Deck Evaluation & Strategy Advice (inspects player's ACTUAL 8-card deck!)
    if (lower.includes('deck') || lower.includes('elixier') || lower.includes('tipp') || lower.includes('strategie') || lower.includes('empfehl') || lower.includes('welche karte') || lower.includes('beste karte')) {
        const tips = [];
        if (parseFloat(deckInfo.avgElixir) > 4.2) {
            tips.push(`Dein Schnitt ist mit ${deckInfo.avgElixir} Elixier ziemlich schwer – vielleicht eine 1-Elixier-Karte wie Eisgeist oder Skelette reinnehmen!`);
        } else if (parseFloat(deckInfo.avgElixir) < 3.0) {
            tips.push(`Ultra schneller ${deckInfo.avgElixir}-Cycle! Da kannst du den Gegner richtig überrennen ⚡`);
        } else {
            tips.push(`Dein Deck hat nen super ${deckInfo.avgElixir}-Elixier-Schnitt!`);
        }
        if (deckInfo.winCons.length === 0) {
            tips.push(`Dir fehlt noch ne richtige Turm-Karte wie Schweinereiter, Golem, Riese oder Koboldriese.`);
        } else {
            tips.push(`Mit ${deckInfo.winCons[0].name} hast du ne starke Win-Condition!`);
        }
        if (deckInfo.airCount < 2) {
            tips.push(`Pass nur vor Luft-Decks (Ballon/Lavahund) auf, nimm evtl. noch Musketierin oder Elektrodrache mit.`);
        }

        return {
            replies: [
                {
                    sender: addressedBot ? addressedBot.name : leaderOrCo.name,
                    text: `${tips.slice(0, 2).join(' ')} 🧠`
                },
                {
                    sender: secondaryBot.name,
                    text: deckInfo.spells.length === 0
                        ? `Und vergiss nicht mindestens einen Zauber wie Kampfholz, Knall oder Feuerball mitzunehmen! 🔥`
                        : `Finde ${randomDeckCard.name} in deinem Deck auch richtig stark, ${pName}! 🔥`
                }
            ],
            shouldKick: false
        };
    }

    // 8. 1v1 Friendly Battle / Duel Challenges
    if (lower.includes('1v1') || lower.includes('kampf') || lower.includes('duell') || lower.includes('testkampf') || lower.includes('gegen mich') || lower.includes('zocken')) {
        const challenger = addressedBot || (game.preferredDuelOpponent ? bots.find(b => b.name === game.preferredDuelOpponent) : null) || spicyBot;
        return {
            replies: [
                {
                    sender: challenger.name,
                    text: pick([
                        `Bin dabei ${pName}! Drück oben auf „Testkampf (1v1)“, ich nehm direkt an! ⚔️🔥`,
                        `Oh, du forderst mich heraus? Starte den Testkampf, ich zeig dir mein neues Deck! 😈👑`
                    ])
                },
                {
                    sender: friendlyBot.name,
                    text: `Ui das wird spannend! Viel Glück euch beiden! 🍿`
                }
            ],
            shouldKick: false
        };
    }

    // 9. Card Donations / Gold / Progress Questions
    if (lower.includes('spende') || lower.includes('brauche') || lower.includes('gib mir') || lower.includes('hat jemand') || lower.includes('gold') || lower.includes('truhe') || lower.includes('lucky')) {
        return {
            replies: [
                {
                    sender: friendlyBot.name,
                    text: lower.includes('gold')
                        ? `Am schnellsten machst du Gold durch Karten spenden (+25 🪙 pro Spende), den Pass Royale und Lucky Drops! 🪙✨`
                        : `Klar ${pName}! Stell einfach oben eine Karten-Anfrage rein, dann spenden wir dir direkt! 🃏`
                },
                {
                    sender: leaderOrCo.name,
                    text: `Im Shop gibt's auch regelmäßig kostenlose Truhen und Angebote, lohnt sich immer reinzuschauen!`
                }
            ],
            shouldKick: false
        };
    }

    // 10. Personal / Human Smalltalk Questions (Who is online, age, where from, what doing, time, how are you)
    if (lower.includes('wie alt') || lower.includes('alter')) {
        const p1 = getProfile(primaryBot);
        const p2 = getProfile(secondaryBot);
        return {
            replies: [
                { sender: primaryBot.name, text: `Ich bin ${p1.age} und zock schon ewig Clash Royale 😄 Und du ${pName}?` },
                { sender: secondaryBot.name, text: `Bin ${p2.age}, bei uns im Clan ist alles gemischt! 👑` }
            ],
            shouldKick: false
        };
    }
    if (lower.includes('woher') || lower.includes('wohnst') || lower.includes('stadt') || lower.includes('kommst du') || lower.includes('kommt ihr')) {
        const p1 = getProfile(primaryBot);
        const p2 = getProfile(secondaryBot);
        return {
            replies: [
                { sender: primaryBot.name, text: `Ich komm aus ${p1.city} 👋 Und du so, ${pName}?` },
                { sender: secondaryBot.name, text: `Grüße aus ${p2.city}! 😄` }
            ],
            shouldKick: false
        };
    }
    if (lower.includes('online') || lower.includes('da?') || lower.includes('jemand da') || lower.includes('aktiv') || lower.includes('lebt')) {
        return {
            replies: [
                { sender: friendlyBot.name, text: `Klar sind wir da ${pName}! 😄 Immer aktiv hier!` },
                { sender: spicyBot.name, text: `Bin gerade aus nem knappen Overtime-Match raus, was geht ab? ⚔️` }
            ],
            shouldKick: false
        };
    }
    if (lower.includes('wie spät') || lower.includes('uhrzeit')) {
        const now = new Date();
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        return {
            replies: [
                { sender: primaryBot.name, text: `Bei mir ist es gerade ${hh}:${mm} Uhr – perfekte Zeit für noch ein Match! ⏰👑` }
            ],
            shouldKick: false
        };
    }
    if (lower.includes('wie geht') || lower.includes('alles gut') || lower.includes('was geht') || lower.includes('was macht ihr')) {
        return {
            replies: [
                {
                    sender: primaryBot.name,
                    text: pick([
                        `Alles bestens ${pName}! Ich versuch gerade meine ${pick(getProfile(primaryBot).favCards)} hochzuleveln. Und bei dir? 😄`,
                        `Läuft super! Hab eben 3 Kronen in der 3D-Arena geholt 🏆 Was machst du gerade?`
                    ])
                },
                {
                    sender: secondaryBot.name,
                    text: `Bei mir auch entspannt, hab nur eben knapp gegen nen Golem-Push verloren 😅`
                }
            ],
            shouldKick: false
        };
    }
    if (lower.includes('hallo') || lower.includes('hi') || lower.includes('hey') || lower.includes('moin') || lower.includes('servus') || lower.includes('guten')) {
        return {
            replies: [
                {
                    sender: addressedBot ? addressedBot.name : friendlyBot.name,
                    text: pick([
                        `Hey ${pName}! Schön dass du on bist! 👋😄`,
                        `Moin ${pName}! Bereit ein paar Türme einzureißen? 👑⚔️`,
                        `Servus ${pName}! Wie läuft's heute in der Arena? 🔥`
                    ])
                },
                {
                    sender: secondaryBot.name,
                    text: `Hi ${pName}! Dein ${randomDeckCard.name}-Deck sieht gefährlich aus heute 😎`
                }
            ],
            shouldKick: false
        };
    }
    if (lower.includes('danke') || lower.includes('thx') || lower.includes('ehre')) {
        return {
            replies: [
                { sender: friendlyBot.name, text: `Immer gern ${pName}! Dafür ist ein Clan doch da 🙌🛡️` }
            ],
            shouldKick: false
        };
    }
    if (lower.includes('tschüss') || lower.includes('bye') || lower.includes('nacht') || lower.includes('bin off') || lower.includes('bis dann')) {
        return {
            replies: [
                { sender: friendlyBot.name, text: `Bis bald ${pName}, mach's gut! 👋🌙` },
                { sender: leaderOrCo.name, text: `Ciao ${pName}, wir sehen uns in der Arena! 👑` }
            ],
            shouldKick: false
        };
    }
    if (lower.includes('haha') || lower.includes('lol') || lower.includes('lmao') || lower.includes('xd') || lower.includes('krass') || lower.includes('nice') || lower.includes('geil') || lower.includes('gg')) {
        return {
            replies: [
                {
                    sender: primaryBot.name,
                    text: pick([
                        `Haha ja man 😂🔥`,
                        `Absolut wild heute in der Arena! 😄👑`,
                        `GG! So muss das laufen 💪`
                    ])
                }
            ],
            shouldKick: false
        };
    }

    // 11. Open-Ended Question Fallback (ends with '?' or starts with W-word) -> Thoughtful human-like answer!
    const isQuestion = playerMsg.includes('?') || /^(was|wie|wer|wo|wann|warum|wieso|welche|kannst|könnt|soll|habt|seid|findet|meint)\b/i.test(lower);
    if (isQuestion) {
        const fav = pick(getProfile(primaryBot).favCards);
        return {
            replies: [
                {
                    sender: primaryBot.name,
                    text: pick([
                        `Gute Frage ${pName}! Ich persönlich schwöre ja auf ${fav} – kommt aber echt auf deinen Spielstil an 🤔`,
                        `Hmm schwierige Frage ${pName}… ich würde sagen einfach im Testkampf ausprobieren, da verlierst du keine Trophäen! ⚔️`,
                        `Ehrlich gesagt hab ich mich das auch schon gefragt ${pName} 😅 Was meinen die anderen dazu?`
                    ])
                },
                {
                    sender: secondaryBot.name,
                    text: pick([
                        `Ich bin da voll bei ${primaryBot.name}! Probier's einfach mal mit ${randomDeckCard.name} aus 🔥`,
                        `Kommt drauf an was der Gegner spielt, aber mit nem guten ${deckInfo.avgElixir}-Deck bist du flexibel 👍`
                    ])
                }
            ],
            shouldKick: false
        };
    }

    // 12. Natural Conversational Banter (referencing what the player actually wrote + member-to-member chime-in!)
    const shortSnippet = playerMsg.length > 36 ? playerMsg.slice(0, 36).trim() + '…' : playerMsg;
    return {
        replies: [
            {
                sender: primaryBot.name,
                text: pick([
                    `Haha fühle ich komplett, ${pName}! Genau so läuft's bei mir auch oft 😄`,
                    `Stimmt echt ${pName}! Vor allem in der doppelten Elixier-Phase geht's dann richtig ab 🔥`,
                    `„${shortSnippet}“ – da ist echt was dran ${pName}! 🙌`,
                    `True ${pName}! Ich teste gleich mal ${pick(getProfile(primaryBot).favCards)} dagegen aus ⚔️`
                ])
            },
            {
                sender: secondaryBot.name,
                text: pick([
                    `Auf jeden Fall! Sag Bescheid wenn du Lust auf ein 1v1 hast, ${pName} 🏆`,
                    `Jep, sehe ich genauso! Unser Clan ist heute richtig aktiv 💪`,
                    `Haha ja man, typisch Clash Royale 😅👑`
                ])
            }
        ],
        shouldKick: false
    };
}

/**
 * Generates organic autonomous Clan activity:
 * - Member-to-member random dialogs (2–3 natural back-and-forth messages!)
 * - Whole-clan questions directed at everyone (including the player!)
 */
export function generateAutonomousClanEvent(game) {
    const bots = (game.clanMembers || []).filter(m => !m.isPlayer);
    if (bots.length < 2) return null;

    const pName = game.playerName || '• NEON •';
    const b1 = pick(bots);
    const others = bots.filter(b => b.id !== b1.id);
    const b2 = pick(others);
    const b3 = others.length > 1 ? pick(others.filter(b => b.id !== b2.id)) : b1;
    const c1 = pick(CARD_DEFS);
    const c2 = pick(CARD_DEFS.filter(c => c.id !== c1.id));

    // 45% chance: Ask the whole clan (including the player!) an engaging question
    if (Math.random() < 0.45) {
        const clanQuestions = [
            {
                topic: 'card_choice',
                text: `Kurze Frage an alle: Soll ich lieber ${c1.name} oder ${c2.name} zuerst hochleveln? Was meint ihr? 🤔`
            },
            {
                topic: 'strongest',
                text: `Hey Leute, welche Karte findet ihr aktuell am stärksten im Spiel? ${c1.name} ist bei mir komplett am rasieren 🔥`
            },
            {
                topic: 'annoying',
                text: `Mal ehrlich an den ganzen Clan: Gegen welche Karte verliert ihr am meisten? Mich macht Megaritter immer wahnsinnig 😅`
            },
            {
                topic: 'duel',
                text: `Ey @alle, hat gerade jemand Bock auf nen schnellen 1v1 Testkampf? Will mein neues ${c1.name}-Deck testen! ⚔️`
            },
            {
                topic: 'spirits',
                text: `Frage in die Runde: Spielt ihr 1-Elixier-Karten wie Eisgeist oder Elektrogeist im Deck, oder lieber schwere Karten? ⚡❄️`
            },
            {
                topic: 'trophies',
                text: `Wie läuft euer Trophäen-Push heute so? ${pName}, hast du schon ein paar Kronen geholt? 🏆`
            }
        ];
        const chosen = pick(clanQuestions);
        return {
            question: { asker: b1.name, topic: chosen.topic, ts: Date.now() },
            messages: [
                { sender: b1.name, text: chosen.text }
            ]
        };
    }

    // 55% chance: Random organic member-to-member mini-dialog (2–3 messages!)
    const dialogs = [
        [
            { sender: b1.name, text: `Boah ich hatte gerade ein 1-HP-Turm-Finish in der Verlängerung!! Mein Herz rast immer noch 😂🔥` },
            { sender: b2.name, text: `Haha krass, mit welcher Karte hast du den Turm noch geholt?!` },
            { sender: b1.name, text: `Mit ${c1.name} in der allerletzten Sekunde! Beste Karte 👑` }
        ],
        [
            { sender: b1.name, text: `Leute, ich hab eben aus nem Lucky Drop einfach ${c1.name} gezogen! 😍✨` },
            { sender: b2.name, text: `Glückwunsch!! Ich krieg immer nur Gold daraus 😅` },
            { sender: b3.name, text: `Gönn dir, bau dir direkt ein Deck drum herum!` }
        ],
        [
            { sender: b1.name, text: `Spielt hier eigentlich jemand ${c1.name} + ${c2.name} als Kombo?` },
            { sender: b2.name, text: `Hab ich gestern probiert! Wenn man genug Elixier spart, hält das fast nichts auf 💪` }
        ],
        [
            { sender: b1.name, text: `Alter, schon wieder gegen Golem + Nachthexe verloren… wie kontert ihr das bitte?! 😤` },
            { sender: b2.name, text: `Immer Infernoturm in die Mitte stellen und Gift auf die Nachthexe werfen, klappt bei mir fast immer 🧠` },
            { sender: b1.name, text: `Stimmt, probier ich nächste Runde direkt mal aus, danke!` }
        ],
        [
            { sender: b1.name, text: `Die 3D-Grafik in den Matches sieht mit den neuen Modellen echt wild aus, vor allem der Koboldriese 😂🔥` },
            { sender: b2.name, text: `Ja man, und der Königsgeist wenn er unsichtbar schwebt 👻👑` }
        ],
        [
            { sender: b1.name, text: `Wer hat eigentlich die meisten Spenden diese Woche? Ich brauch unbedingt noch Gold 🪙` },
            { sender: b2.name, text: `Stell einfach ne Anfrage rein, wir pushen gegenseitig unsere Karten hoch! 🃏` }
        ]
    ];

    return {
        question: null,
        messages: pick(dialogs)
    };
}
