import { ClashGame } from './game-core.js';
import { attachClanMethods } from './clan.js';
import { attachLeaderboardMethods } from './leaderboard.js';
import { attachProgressionMethods } from './progression.js';
import { attachBattleMethods } from './battle.js';
import { attachRendererMethods } from './renderer.js';
import { setupCloudAndMultiplayer } from './persistence.js';

attachClanMethods(ClashGame);
attachLeaderboardMethods(ClashGame);
attachProgressionMethods(ClashGame);
attachBattleMethods(ClashGame);
attachRendererMethods(ClashGame);

try {
    setupCloudAndMultiplayer();
} catch (err) {
    console.error('Init fallback:', err);
    if (!window.game) {
        window.game = new ClashGame();
    }
}
