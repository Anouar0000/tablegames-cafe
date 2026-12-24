import React, { useEffect, useState } from 'react';
import { ALL_WORD_GRID_WORDS, shuffleArray } from '../data/morePacks';
import { pickFreshBatch } from '../lib/freshPicker';
import {
  loadPlayerSecret,
  mergeWordsIntoWordbook,
  promoteSpectators,
  savePlayerSecret,
  updateRoomPublic,
} from '../lib/roomStore';

const BOARD_PRESETS = {
  3: {
    size: 3,
    count: 9,
    label: '3×3 Mini',
    coopTargets: 2,
    coopTraps: 1,
    coopTurns: 6,
    teamStart: 4,
    teamSecond: 3,
    teamNeutral: 1,
  },
  4: {
    size: 4,
    count: 16,
    label: '4×4 Quick',
    coopTargets: 4,
    coopTraps: 1,
    coopTurns: 8,
    teamStart: 6,
    teamSecond: 5,
    teamNeutral: 4,
  },
  5: {
    size: 5,
    count: 25,
    label: '5×5 Classic',
    coopTargets: 6,
    coopTraps: 2,
    coopTurns: 10,
    teamStart: 9,
    teamSecond: 8,
    teamNeutral: 7,
  },
};

function getPreset(boardSize) {
  return BOARD_PRESETS[boardSize] || BOARD_PRESETS[5];
}

function normalizeList(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val.filter((v) => v !== undefined && v !== null);
  return Object.values(val);
}

function buildTeamKey(startingTeam = 'red', boardSize = 5) {
  const preset = getPreset(boardSize);
  const otherTeam = startingTeam === 'red' ? 'blue' : 'red';
  const roles = [
    ...Array(preset.teamStart).fill(startingTeam),
    ...Array(preset.teamSecond).fill(otherTeam),
    ...Array(preset.teamNeutral).fill('neutral'),
    'assassin',
  ];
  return shuffleArray(roles);
}

export function createInitialWordGridState(
  playerOrder,
  difficulty,
  customTeams = null,
  boardSize = 5,
  skipCoopSetup = false
) {
  const preset = getPreset(boardSize);

  if (playerOrder.length === 4) {
    const startingTeam = Math.random() < 0.5 ? 'red' : 'blue';
    const boardWords = pickFreshBatch(
      ALL_WORD_GRID_WORDS,
      preset.count,
      (w) => w.word,
      'word_grid_words'
    );
    const teams = customTeams || {
      red: { clueGiver: playerOrder[0], guesser: playerOrder[1] },
      blue: { clueGiver: playerOrder[2], guesser: playerOrder[3] },
    };
    return {
      type: 'word-grid',
      mode: 'teams',
      boardSize: preset.size,
      matchId: 'wg-2v2-' + Date.now(),
      difficulty,
      phase: customTeams ? 'clue' : 'team_setup',
      words: boardWords,
      teamKey: buildTeamKey(startingTeam, preset.size),
      teams,
      startingTeam,
      activeTeam: startingTeam,
      currentClue: null,
      guessesLeft: 0,
      guessesMadeThisTurn: 0,
      revealedIndices: [],
      winnerTeam: null,
      winReason: '',
      lastNote: '',
      log: [],
    };
  }

  const boardWords = pickFreshBatch(
    ALL_WORD_GRID_WORDS,
    preset.count,
    (w) => w.word,
    'word_grid_words'
  );
  return {
    type: 'word-grid',
    mode: 'coop',
    boardSize: preset.size,
    matchId: 'wg-' + Date.now(),
    difficulty,
    phase: skipCoopSetup ? 'clue' : 'coop_setup',
    words: boardWords,
    targetsPerPlayer: preset.coopTargets,
    trapsPerPlayer: preset.coopTraps,
    startingTurns: preset.coopTurns,
    clueGiverId: playerOrder[0],
    guesserId: playerOrder[1] || playerOrder[0],
    turnsLeft: preset.coopTurns,
    currentClue: null,
    guessesLeft: 0,
    pendingTile: null,
    greenIndices: [],
    foundByKey: {
      [playerOrder[0]]: [],
      ...(playerOrder[1] ? { [playerOrder[1]]: [] } : {}),
    },
    neutralByKey: {
      [playerOrder[0]]: [],
      ...(playerOrder[1] ? { [playerOrder[1]]: [] } : {}),
    },
    trapHitIndex: null,
    lastNote: '',
    log: [],
  };
}

function generatePrivateKey(boardLen = 25, targetCount = 6, trapCount = 2) {
  const indices = shuffleArray([...Array(boardLen).keys()]);
  const targets = indices.slice(0, targetCount);
  const traps = indices.slice(targetCount, targetCount + trapCount);
  return {
    targets,
    traps,
    trap: traps[0],
  };
}

/* ==========================================================================
   4-PLAYER 2v2 CODENAMES TEAM BATTLE SUB-COMPONENT
   ========================================================================== */
function WordGridTeamBattle({ room, uid, onInspectWord, onExitToLobby, onActivity }) {
  const game = room.game;
  const [clueWord, setClueWord] = useState('');
  const [clueNum, setClueNum] = useState(2);
  const [showRules, setShowRules] = useState(false);

  const words = normalizeList(game.words);
  const roles = normalizeList(game.teamKey);
  const revealed = normalizeList(game.revealedIndices);
  const log = normalizeList(game.log);

  const redTeam = game.teams?.red || {
    clueGiver: room.playerOrder[0],
    guesser: room.playerOrder[1],
  };
  const blueTeam = game.teams?.blue || {
    clueGiver: room.playerOrder[2],
    guesser: room.playerOrder[3],
  };

  const nameOf = (pid) => room.players[pid]?.name || 'Player';
  const myTeam =
    uid === redTeam.clueGiver || uid === redTeam.guesser
      ? 'red'
      : uid === blueTeam.clueGiver || uid === blueTeam.guesser
      ? 'blue'
      : null;
  const isSpymaster = uid === redTeam.clueGiver || uid === blueTeam.clueGiver;
  const activeTeam = game.activeTeam || 'red';
  const activeTeamObj = activeTeam === 'red' ? redTeam : blueTeam;
  const activeTeamLabel = activeTeam === 'red' ? 'Crimson' : 'Sapphire';
  const isMyClueTurn = game.phase === 'clue' && activeTeamObj.clueGiver === uid;
  const isMyGuessTurn = game.phase === 'guess' && activeTeamObj.guesser === uid;

  const redTotal = roles.filter((r) => r === 'red').length;
  const blueTotal = roles.filter((r) => r === 'blue').length;
  const redLeft = roles.filter((r, i) => r === 'red' && !revealed.includes(i)).length;
  const blueLeft = roles.filter((r, i) => r === 'blue' && !revealed.includes(i)).length;

  useEffect(() => {
    if (!onActivity) return;
    if (game.phase === 'team_setup') {
      onActivity('Setting up 2v2 teams…');
    } else if (game.phase === 'clue') {
      onActivity(
        isMyClueTurn
          ? `Writing ${activeTeamLabel} clue…`
          : `Waiting for ${nameOf(activeTeamObj.clueGiver)}’s clue`
      );
    } else if (game.phase === 'guess') {
      onActivity(
        isMyGuessTurn
          ? 'Picking a word on the grid…'
          : `Watching ${nameOf(activeTeamObj.guesser)} guess…`
      );
    } else if (game.phase === 'finished') {
      onActivity(`${game.winnerTeam === 'red' ? 'Crimson' : 'Sapphire'} won!`);
    }
  }, [
    onActivity,
    game.phase,
    isMyClueTurn,
    isMyGuessTurn,
    activeTeamLabel,
    activeTeamObj.clueGiver,
    activeTeamObj.guesser,
    game.winnerTeam,
  ]);

  const handleSwapTeamRoles = async (teamKey) => {
    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'team_setup') return current;
      const t = current.game.teams?.[teamKey];
      if (!t) return current;
      return {
        ...current,
        game: {
          ...current.game,
          teams: {
            ...current.game.teams,
            [teamKey]: { clueGiver: t.guesser, guesser: t.clueGiver },
          },
        },
      };
    });
  };

  const handleShuffleTeams = async () => {
    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'team_setup') return current;
      const shuffled = shuffleArray([...current.playerOrder]);
      return {
        ...current,
        game: {
          ...current.game,
          teams: {
            red: { clueGiver: shuffled[0], guesser: shuffled[1] },
            blue: { clueGiver: shuffled[2], guesser: shuffled[3] },
          },
        },
      };
    });
  };

  const handleChangeTeamBoardSize = async (nextSize) => {
    const preset = getPreset(nextSize);
    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'team_setup') return current;
      const startTeam = current.game.startingTeam || 'red';
      const nextWords = pickFreshBatch(
        ALL_WORD_GRID_WORDS,
        preset.count,
        (w) => w.word,
        'word_grid_words'
      );
      return {
        ...current,
        game: {
          ...current.game,
          boardSize: preset.size,
          words: nextWords,
          teamKey: buildTeamKey(startTeam, preset.size),
        },
      };
    });
  };

  const handleBeginTeamMatch = async () => {
    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'team_setup') return current;
      const first = current.game.startingTeam === 'blue' ? 'Sapphire' : 'Crimson';
      const preset = getPreset(current.game.boardSize || 5);
      return {
        ...current,
        game: {
          ...current.game,
          phase: 'clue',
          log: [
            `2v2 Codenames (${preset.size}×${preset.size}) started! ${first} Team goes first (${preset.teamStart} words to find).`,
          ],
        },
      };
    });
  };

  const handleSendClue = async (e) => {
    e.preventDefault();
    if (!isMyClueTurn) return;
    const clean = clueWord.trim().split(/\s+/)[0]?.slice(0, 28) || '';
    if (!clean) return;
    setClueWord('');
    const num = Number(clueNum);
    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'clue') return current;
      const tLabel = current.game.activeTeam === 'red' ? 'Crimson' : 'Sapphire';
      const giverName = current.players[uid]?.name || 'Clue Giver';
      return {
        ...current,
        game: {
          ...current.game,
          phase: 'guess',
          currentClue: { word: clean, number: num },
          guessesLeft: num === 99 ? 25 : num + 1,
          guessesMadeThisTurn: 0,
          lastNote: '',
          log: [
            ...normalizeList(current.game.log).slice(-14),
            `[${tLabel}] ${giverName} gave clue: “${clean} — ${num === 99 ? '∞' : num}”`,
          ],
        },
      };
    });
  };

  const handleTapTeamTile = async (idx) => {
    if (!isMyGuessTurn) return;
    if (revealed.includes(idx)) return;

    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'guess') return current;
      const g = current.game;
      const curRevealed = normalizeList(g.revealedIndices);
      if (curRevealed.includes(idx)) return current;

      const curWords = normalizeList(g.words);
      const curRoles = normalizeList(g.teamKey);
      const curLog = normalizeList(g.log);
      const pickedWord = curWords[idx];
      const tileRole = curRoles[idx] || 'neutral';
      const curTeam = g.activeTeam || 'red';
      const otherTeam = curTeam === 'red' ? 'blue' : 'red';
      const curTeamLabel = curTeam === 'red' ? 'Crimson' : 'Sapphire';
      const otherTeamLabel = otherTeam === 'red' ? 'Crimson' : 'Sapphire';
      const guesserName = current.players[uid]?.name || 'Guesser';

      const nextRevealed = [...curRevealed, idx];
      const nextWordbook = pickedWord
        ? mergeWordsIntoWordbook(current.wordbook, [
            { ...pickedWord, level: pickedWord.level || 'English' },
          ])
        : current.wordbook;

      // 1. Hit the Assassin -> instant loss!
      if (tileRole === 'assassin') {
        return {
          ...current,
          wordbook: nextWordbook,
          game: {
            ...g,
            phase: 'finished',
            revealedIndices: nextRevealed,
            winnerTeam: otherTeam,
            winReason: `${guesserName} tapped “${pickedWord?.word}” — the Assassin! ${otherTeamLabel} Team wins immediately!`,
            lastNote: `☠️ “${pickedWord?.word}” was the Assassin!`,
            log: [
              ...curLog.slice(-14),
              `[${curTeamLabel}] ${guesserName} tapped “${pickedWord?.word}” — ☠️ ASSASSIN!`,
            ],
          },
        };
      }

      // Check remaining team cards after this reveal
      const remCur = curRoles.filter((r, i) => r === curTeam && !nextRevealed.includes(i)).length;
      const remOther = curRoles.filter(
        (r, i) => r === otherTeam && !nextRevealed.includes(i)
      ).length;

      // 2. Hit own team's word!
      if (tileRole === curTeam) {
        if (remCur === 0) {
          return {
            ...current,
            wordbook: nextWordbook,
            game: {
              ...g,
              phase: 'finished',
              revealedIndices: nextRevealed,
              winnerTeam: curTeam,
              winReason: `${curTeamLabel} Team found all of their words!`,
              lastNote: `🎉 “${pickedWord?.word}” was ${curTeamLabel}’s final word!`,
              log: [
                ...curLog.slice(-14),
                `[${curTeamLabel}] ${guesserName} found “${pickedWord?.word}” — VICTORY!`,
              ],
            },
          };
        }
        const remainingGuesses = Math.max(0, (g.guessesLeft || 1) - 1);
        const nextMade = (g.guessesMadeThisTurn || 0) + 1;
        if (remainingGuesses <= 0) {
          return {
            ...current,
            wordbook: nextWordbook,
            game: {
              ...g,
              phase: 'clue',
              activeTeam: otherTeam,
              revealedIndices: nextRevealed,
              currentClue: null,
              guessesLeft: 0,
              guessesMadeThisTurn: 0,
              lastNote: `Nice! “${pickedWord?.word}” is ${curTeamLabel}! Turn passes to ${otherTeamLabel}.`,
              log: [
                ...curLog.slice(-14),
                `[${curTeamLabel}] ${guesserName} found “${pickedWord?.word}” ✓ (Turn ends)`,
              ],
            },
          };
        }
        return {
          ...current,
          wordbook: nextWordbook,
          game: {
            ...g,
            phase: 'guess',
            revealedIndices: nextRevealed,
            guessesLeft: remainingGuesses,
            guessesMadeThisTurn: nextMade,
            lastNote: `Yes! “${pickedWord?.word}” is ${curTeamLabel}! Guess again or end turn.`,
            log: [
              ...curLog.slice(-14),
              `[${curTeamLabel}] ${guesserName} found “${pickedWord?.word}” ✓`,
            ],
          },
        };
      }

      // 3. Hit the OTHER team's word!
      if (tileRole === otherTeam) {
        if (remOther === 0) {
          return {
            ...current,
            wordbook: nextWordbook,
            game: {
              ...g,
              phase: 'finished',
              revealedIndices: nextRevealed,
              winnerTeam: otherTeam,
              winReason: `${guesserName} accidentally uncovered ${otherTeamLabel}’s final word (“${pickedWord?.word}”)!`,
              lastNote: `Oops! “${pickedWord?.word}” was ${otherTeamLabel}’s last word!`,
              log: [
                ...curLog.slice(-14),
                `[${curTeamLabel}] ${guesserName} tapped “${pickedWord?.word}” (${otherTeamLabel}’s last word!)`,
              ],
            },
          };
        }
        return {
          ...current,
          wordbook: nextWordbook,
          game: {
            ...g,
            phase: 'clue',
            activeTeam: otherTeam,
            revealedIndices: nextRevealed,
            currentClue: null,
            guessesLeft: 0,
            guessesMadeThisTurn: 0,
            lastNote: `Oops! “${pickedWord?.word}” belongs to ${otherTeamLabel} Team! Turn passes.`,
            log: [
              ...curLog.slice(-14),
              `[${curTeamLabel}] ${guesserName} tapped “${pickedWord?.word}” (${otherTeamLabel} card!)`,
            ],
          },
        };
      }

      // 4. Neutral bystander
      return {
        ...current,
        wordbook: nextWordbook,
        game: {
          ...g,
          phase: 'clue',
          activeTeam: otherTeam,
          revealedIndices: nextRevealed,
          currentClue: null,
          guessesLeft: 0,
          guessesMadeThisTurn: 0,
          lastNote: `“${pickedWord?.word}” was Neutral. Turn passes to ${otherTeamLabel} Team!`,
          log: [
            ...curLog.slice(-14),
            `[${curTeamLabel}] ${guesserName} tapped “${pickedWord?.word}” (Neutral)`,
          ],
        },
      };
    });
  };

  const handleEndTurn = async () => {
    if (!isMyGuessTurn) return;
    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'guess') return current;
      const curTeam = current.game.activeTeam || 'red';
      const otherTeam = curTeam === 'red' ? 'blue' : 'red';
      const otherLabel = otherTeam === 'red' ? 'Crimson' : 'Sapphire';
      const guesserName = current.players[uid]?.name || 'Guesser';
      return {
        ...current,
        game: {
          ...current.game,
          phase: 'clue',
          activeTeam: otherTeam,
          currentClue: null,
          guessesLeft: 0,
          guessesMadeThisTurn: 0,
          lastNote: `${guesserName} ended their turn. Now it’s ${otherLabel} Team’s turn!`,
          log: [
            ...normalizeList(current.game.log).slice(-14),
            `${guesserName} ended their turn → ${otherLabel} Team’s turn.`,
          ],
        },
      };
    });
  };

  const handlePlayAgain = async (swapRoles = false) => {
    await updateRoomPublic(room.code, (current) => {
      const promoted = promoteSpectators(current);
      const nextTeams =
        swapRoles && current.game?.teams && promoted.playerOrder.length === 4
          ? {
              red: {
                clueGiver: current.game.teams.red.guesser,
                guesser: current.game.teams.red.clueGiver,
              },
              blue: {
                clueGiver: current.game.teams.blue.guesser,
                guesser: current.game.teams.blue.clueGiver,
              },
            }
          : null;
      return {
        ...promoted,
        game: createInitialWordGridState(
          promoted.playerOrder,
          promoted.difficulty,
          nextTeams,
          current.game?.boardSize || 5
        ),
      };
    });
  };

  return (
    <section className="card game-stage">
      <div className="calm-stage-bar">
        <div className="calm-meta">
          <span className="calm-game-name">Word Grid · 2v2</span>
          <span className="pill pill-warm">
            {isSpymaster ? 'Clue Giver (Spymaster)' : 'Guesser'}
          </span>
        </div>
        <div className="stage-actions">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setShowRules((v) => !v)}
          >
            {showRules ? 'Hide Rules' : 'Rules'}
          </button>
          <button type="button" className="btn btn-end-game btn-sm" onClick={onExitToLobby}>
            End Game
          </button>
        </div>
      </div>

      {showRules && (
        <div className="rules-box">
          <strong>2v2 Codenames Rules:</strong> Two teams (<strong>Crimson</strong> vs{' '}
          <strong>Sapphire</strong>) race on a 5×5 board of 25 English words. Only the two{' '}
          <strong>Clue Givers</strong> see the color key (9 words for the starting team, 8 for the
          second, 7 Neutrals, and <strong>1 Black Assassin</strong>). Give a{' '}
          <strong>1-word clue + number</strong> so your Guesser finds all of your team’s words first
          — touching the Assassin loses instantly!
        </div>
      )}

      {/* TEAM & ROLE SETUP SCREEN */}
      {game.phase === 'team_setup' ? (
        <div className="stack-md">
          {(() => {
            const preset = getPreset(game.boardSize || (words.length <= 9 ? 3 : words.length <= 16 ? 4 : 5));
            return (
              <>
                <div className="theme-picker-row">
                  <span className="muted-tiny">Board Size:</span>
                  <div className="theme-pills">
                    {[3, 4, 5].map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        className={`btn btn-sm ${preset.size === sz ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => handleChangeTeamBoardSize(sz)}
                      >
                        {BOARD_PRESETS[sz].label} ({BOARD_PRESETS[sz].count})
                      </button>
                    ))}
                  </div>
                </div>

                <div className="wg-team-setup-grid">
                  <div className="wg-setup-card is-red">
                    <div className="secret-word-top">
                      <strong>Crimson Team</strong>
                      {game.startingTeam === 'red' && (
                        <span className="pill pill-accent">Starts ({preset.teamStart} words)</span>
                      )}
                    </div>
                    <div className="wg-role-row">
                      <span className="muted-tiny">Clue Giver</span>
                      <strong>
                        {nameOf(redTeam.clueGiver)}
                        {redTeam.clueGiver === uid ? ' (You)' : ''}
                      </strong>
                    </div>
                    <div className="wg-role-row">
                      <span className="muted-tiny">Guesser</span>
                      <strong>
                        {nameOf(redTeam.guesser)}
                        {redTeam.guesser === uid ? ' (You)' : ''}
                      </strong>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleSwapTeamRoles('red')}
                    >
                      Swap Crimson Roles ⇄
                    </button>
                  </div>

                  <div className="wg-setup-card is-blue">
                    <div className="secret-word-top">
                      <strong>Sapphire Team</strong>
                      {game.startingTeam === 'blue' && (
                        <span className="pill pill-warm">Starts ({preset.teamStart} words)</span>
                      )}
                    </div>
                    <div className="wg-role-row">
                      <span className="muted-tiny">Clue Giver</span>
                      <strong>
                        {nameOf(blueTeam.clueGiver)}
                        {blueTeam.clueGiver === uid ? ' (You)' : ''}
                      </strong>
                    </div>
                    <div className="wg-role-row">
                      <span className="muted-tiny">Guesser</span>
                      <strong>
                        {nameOf(blueTeam.guesser)}
                        {blueTeam.guesser === uid ? ' (You)' : ''}
                      </strong>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleSwapTeamRoles('blue')}
                    >
                      Swap Sapphire Roles ⇄
                    </button>
                  </div>
                </div>

                <div className="summary-actions">
                  <button type="button" className="btn btn-secondary" onClick={handleShuffleTeams}>
                    Shuffle Teams
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-lg"
                    onClick={handleBeginTeamMatch}
                  >
                    Start Game
                  </button>
                </div>
              </>
            );
          })()}
        </div>
      ) : (
        <>
          {/* TEAM SCOREBOARD BAR */}
          <div className="wg-teams-bar">
            <div className={`wg-team-pill is-red ${activeTeam === 'red' && game.phase !== 'finished' ? 'is-turn' : ''}`}>
              <strong>Crimson: {redLeft}/{redTotal} left</strong>
              <span>
                · Clue: {nameOf(redTeam.clueGiver)} · Guess: {nameOf(redTeam.guesser)}
              </span>
            </div>
            <div className={`wg-team-pill is-blue ${activeTeam === 'blue' && game.phase !== 'finished' ? 'is-turn' : ''}`}>
              <strong>Sapphire: {blueLeft}/{blueTotal} left</strong>
              <span>
                · Clue: {nameOf(blueTeam.clueGiver)} · Guess: {nameOf(blueTeam.guesser)}
              </span>
            </div>
          </div>

          {game.lastNote && <div className="notice-strip">{game.lastNote}</div>}

          {/* CODENAMES BOARD */}
          <div
            className={`wg-grid ${
              words.length <= 9 ? 'wg-grid-3' : words.length >= 25 ? 'wg-grid-5' : ''
            }`}
          >
            {words.map((item, idx) => {
              const isRev = revealed.includes(idx) || game.phase === 'finished';
              const role = roles[idx] || 'neutral';
              const clickable = isMyGuessTurn && !isRev;

              let tileTone = 'is-unrevealed';
              if (isRev) {
                tileTone = `is-rev-${role}`;
              } else if (isSpymaster) {
                tileTone = `is-spy-${role}`;
              }

              return (
                <div
                  key={item.word + idx}
                  className={[
                    'wg-tile',
                    'wg-team-tile',
                    tileTone,
                    clickable ? 'is-clickable' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => clickable && handleTapTeamTile(idx)}
                  role={clickable ? 'button' : undefined}
                  tabIndex={clickable ? 0 : undefined}
                  onKeyDown={(e) => e.key === 'Enter' && clickable && handleTapTeamTile(idx)}
                >
                  <button
                    type="button"
                    className="mini-info-btn wg-corner-info"
                    title={`Meaning of ${item.word}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onInspectWord({ ...item, level: game.difficulty });
                    }}
                  >
                    ?
                  </button>
                  <span className="wg-word wg-word-plaque">
                    {(isRev || isSpymaster) && role === 'assassin' ? `☠ ${item.word}` : item.word}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="wg-legend muted-tiny">
            <span>
              <span className="key-dot dot-team-red" /> Crimson
            </span>
            <span>
              <span className="key-dot dot-team-blue" /> Sapphire
            </span>
            <span>
              <span className="key-dot dot-neutral" /> Neutral
            </span>
            <span>
              <span className="key-dot dot-assassin" /> Assassin (Instant Loss)
            </span>
            {isSpymaster && <span>· Only Clue Givers see unrevealed colors</span>}
          </div>

          {/* CLUE PHASE */}
          {game.phase === 'clue' && (
            isMyClueTurn ? (
              <form className="action-panel" onSubmit={handleSendClue}>
                <p className="action-prompt">
                  <strong>{activeTeamLabel} Clue Giver:</strong> Give a{' '}
                  <strong>1-word English clue</strong> + count for{' '}
                  <strong>{nameOf(activeTeamObj.guesser)}</strong>:
                </p>
                <div className="inline-form">
                  <input
                    type="text"
                    className="input"
                    placeholder="One word (e.g. Ocean)"
                    maxLength={28}
                    value={clueWord}
                    onChange={(e) => setClueWord(e.target.value.replace(/\s+/g, ''))}
                    autoFocus
                  />
                  <select
                    className="input num-select"
                    value={clueNum}
                    onChange={(e) => setClueNum(Number(e.target.value))}
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n} word{n > 1 ? 's' : ''}
                      </option>
                    ))}
                    <option value={99}>∞ (Unlimited)</option>
                  </select>
                  <button type="submit" className="btn btn-primary" disabled={!clueWord.trim()}>
                    Send Clue
                  </button>
                </div>
              </form>
            ) : (
              <div className="waiting-box">
                <p>
                  Waiting for <strong>{nameOf(activeTeamObj.clueGiver)}</strong> ({activeTeamLabel}{' '}
                  Clue Giver) to give a 1-word clue…
                </p>
              </div>
            )
          )}

          {/* GUESS PHASE */}
          {game.phase === 'guess' && game.currentClue && (
            <div className="action-panel">
              <div className="clue-spotlight">
                <span className="muted-tiny">
                  {activeTeamLabel} Clue by {nameOf(activeTeamObj.clueGiver)}
                </span>
                <div className="clue-spotlight-text">
                  “{game.currentClue.word}” —{' '}
                  {game.currentClue.number === 99 ? '∞' : game.currentClue.number}
                </div>
              </div>
              {isMyGuessTurn ? (
                <div className="guess-confirm">
                  <p className="action-prompt">
                    Tap a word on the 5×5 board above (
                    {game.currentClue.number === 99
                      ? 'unlimited guesses'
                      : `${game.guessesLeft} guess${game.guessesLeft === 1 ? '' : 'es'} left`}
                    ).
                  </p>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={(game.guessesMadeThisTurn || 0) < 1}
                    onClick={handleEndTurn}
                  >
                    {(game.guessesMadeThisTurn || 0) < 1
                      ? 'Pick at least 1 word first'
                      : 'Stop Guessing & End Turn'}
                  </button>
                </div>
              ) : (
                <p className="muted-text center-text">
                  Watching <strong>{nameOf(activeTeamObj.guesser)}</strong> ({activeTeamLabel}{' '}
                  Guesser) pick a word…
                </p>
              )}
            </div>
          )}

          {/* FINISHED PHASE */}
          {game.phase === 'finished' && (
            <div className="summary-box">
              <span className="pill pill-warm">
                {myTeam === game.winnerTeam ? '👑 Your Team Wins!' : 'Match Complete'}
              </span>
              <h3 className="display-title summary-score">
                {game.winnerTeam === 'red' ? 'Crimson Team Wins!' : 'Sapphire Team Wins!'}
              </h3>
              <p className="muted-text">{game.winReason}</p>
              <div className="summary-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => handlePlayAgain(true)}
                >
                  Play Again (Swap Clue Givers)
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => handlePlayAgain(false)}
                >
                  Change Teams
                </button>
                <button type="button" className="btn btn-secondary" onClick={onExitToLobby}>
                  Café Lounge
                </button>
              </div>
            </div>
          )}

          {log.length > 0 && (
            <div className="trail-box">
              <div className="trail-heading">Board Log</div>
              <div className="compact-log">
                {log.slice(-8).map((line, i) => (
                  <div key={i} className="muted-tiny">
                    • {line}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/* ==========================================================================
   MAIN EXPORT — ROUTES 2P CO-OP DUET vs 4P 2v2 CODENAMES
   ========================================================================== */
export function WordGridGame({ room, uid, onInspectWord, onExitToLobby, onActivity }) {
  const game = room.game;
  if (game?.mode === 'teams') {
    return (
      <WordGridTeamBattle
        room={room}
        uid={uid}
        onInspectWord={onInspectWord}
        onExitToLobby={onExitToLobby}
        onActivity={onActivity}
      />
    );
  }

  return (
    <WordGridCoop
      room={room}
      uid={uid}
      onInspectWord={onInspectWord}
      onExitToLobby={onExitToLobby}
      onActivity={onActivity}
    />
  );
}

function WordGridCoop({ room, uid, onInspectWord, onExitToLobby, onActivity }) {
  const game = room.game;
  const [myKey, setMyKey] = useState(null);
  const [clueWord, setClueWord] = useState('');
  const [clueNum, setClueNum] = useState(2);
  const [showRules, setShowRules] = useState(false);

  const words = normalizeList(game.words);
  const log = normalizeList(game.log);
  const inferredSize = words.length <= 9 ? 3 : words.length <= 16 ? 4 : 5;
  const preset = getPreset(game.boardSize || inferredSize);
  const targetsPerPlayer = game.targetsPerPlayer || preset.coopTargets;
  const trapsPerPlayer = game.trapsPerPlayer || preset.coopTraps;
  const startingTurns = game.startingTurns || preset.coopTurns;

  const isClueGiver = game.clueGiverId === uid;
  const isGuesser = game.guesserId === uid;
  const clueGiverName = room.players[game.clueGiverId]?.name || 'Player 1';
  const guesserName = room.players[game.guesserId]?.name || 'Player 2';

  const p1 = room.playerOrder[0];
  const p2 = room.playerOrder[1];
  const partnerUid = room.playerOrder.find((id) => id !== uid) || uid;

  const p1Found = normalizeList(game.foundByKey?.[p1]);
  const p2Found = normalizeList(game.foundByKey?.[p2]);
  const myFound = normalizeList(game.foundByKey?.[uid]);
  const partnerFound = normalizeList(game.foundByKey?.[partnerUid]);
  const myNeutral = normalizeList(game.neutralByKey?.[uid]);
  const partnerNeutral = normalizeList(game.neutralByKey?.[partnerUid]);
  const activeNeutral = normalizeList(game.neutralByKey?.[game.clueGiverId]);

  const myTargetsRemaining = myKey
    ? myKey.targets.filter((idx) => !myFound.includes(idx)).length
    : targetsPerPlayer;

  useEffect(() => {
    if (!onActivity) return;
    if (game.phase === 'coop_setup') {
      onActivity('Choosing board size…');
    } else if (game.phase === 'clue') {
      onActivity(isClueGiver ? 'Writing a 1-word clue…' : `Waiting for ${clueGiverName}’s clue`);
    } else if (game.phase === 'guess') {
      onActivity(isGuesser ? 'Picking a word on the grid…' : `Watching ${guesserName} guess…`);
    } else if (game.phase === 'won') {
      onActivity('Team victory!');
    } else if (game.phase === 'lost_trap' || game.phase === 'lost_turns') {
      onActivity('Board complete');
    }
  }, [onActivity, game.phase, isClueGiver, isGuesser, clueGiverName, guesserName]);

  // Restore or generate my private key once the board is dealt
  useEffect(() => {
    if (game.phase === 'coop_setup') {
      setMyKey(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const saved = await loadPlayerSecret(room.code, uid);
      if (cancelled) return;
      if (saved && saved.game === 'word-grid' && saved.matchId === game.matchId && saved.key) {
        setMyKey(saved.key);
        return;
      }
      const key = generatePrivateKey(
        words.length || preset.count,
        targetsPerPlayer,
        trapsPerPlayer
      );
      await savePlayerSecret(room.code, uid, {
        game: 'word-grid',
        matchId: game.matchId,
        key,
      });
      if (!cancelled) {
        setMyKey(key);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [room.code, uid, game.matchId, game.phase, words.length, preset.count, targetsPerPlayer, trapsPerPlayer]);

  // Clue Giver automatically checks Guesser's tapped tile
  const resolvePendingTile = async () => {
    if (game.phase !== 'checking' || !isClueGiver || game.pendingTile === null) return;
    let key = myKey;
    if (!key) {
      const saved = await loadPlayerSecret(room.code, uid);
      key = saved?.key || null;
    }
    if (!key) return;

    const idx = game.pendingTile;
    const pickedWord = words[idx];
    const keyTraps = Array.isArray(key.traps) ? key.traps : [key.trap];
    const isTrap = keyTraps.includes(idx);
    const isGreen = key.targets.includes(idx);

    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'checking') return current;
      const prevGreen = normalizeList(current.game.greenIndices);
      const prevMyFound = normalizeList(current.game.foundByKey?.[uid]);
      const otherUid = current.playerOrder.find((id) => id !== uid) || uid;
      const otherFound = normalizeList(current.game.foundByKey?.[otherUid]);
      const prevNeutral = normalizeList(current.game.neutralByKey?.[uid]);
      const prevLog = normalizeList(current.game.log);

      const addedWordbook = pickedWord
        ? mergeWordsIntoWordbook(current.wordbook, [
            { ...pickedWord, level: pickedWord.level || 'English' },
          ])
        : current.wordbook;

      if (isTrap) {
        return {
          ...current,
          wordbook: addedWordbook,
          game: {
            ...current.game,
            phase: 'lost_trap',
            pendingTile: null,
            trapHitIndex: idx,
            trapOwnerId: uid,
            lastNote: `Oh no! “${pickedWord?.word}” was ${clueGiverName}’s trap word!`,
            log: [...prevLog, `${guesserName} tapped “${pickedWord?.word}” — TRAP!`],
          },
        };
      }

      if (isGreen) {
        const nextMyFound = prevMyFound.includes(idx) ? prevMyFound : [...prevMyFound, idx];
        const nextGreen = prevGreen.includes(idx) ? prevGreen : [...prevGreen, idx];
        const targetGoal = current.game.targetsPerPlayer || targetsPerPlayer;
        const myDone = nextMyFound.length >= targetGoal;
        const otherDone = otherFound.length >= targetGoal;

        if (myDone && otherDone) {
          return {
            ...current,
            wordbook: addedWordbook,
            game: {
              ...current.game,
              phase: 'won',
              pendingTile: null,
              greenIndices: nextGreen,
              foundByKey: {
                ...(current.game.foundByKey || {}),
                [uid]: nextMyFound,
              },
              lastNote: `Found “${pickedWord?.word}” — all targets cleared!`,
              log: [...prevLog, `${guesserName} found “${pickedWord?.word}” (Green ✓)`],
            },
          };
        }

        const remainingGuesses = Math.max(0, (current.game.guessesLeft || 1) - 1);
        const mustEndTurn = myDone || remainingGuesses <= 0;

        if (mustEndTurn) {
          const nextTurnsLeft = current.game.turnsLeft - 1;
          if (nextTurnsLeft <= 0) {
            return {
              ...current,
              wordbook: addedWordbook,
              game: {
                ...current.game,
                phase: 'lost_turns',
                pendingTile: null,
                greenIndices: nextGreen,
                foundByKey: { ...(current.game.foundByKey || {}), [uid]: nextMyFound },
                turnsLeft: 0,
                lastNote: 'Out of turns before finding the final green words!',
                log: [...prevLog, `${guesserName} found “${pickedWord?.word}” (Green ✓)`],
              },
            };
          }
          const nextClueGiver = !otherDone ? otherUid : uid;
          const nextGuesser = nextClueGiver === uid ? otherUid : uid;
          return {
            ...current,
            wordbook: addedWordbook,
            game: {
              ...current.game,
              phase: 'clue',
              pendingTile: null,
              greenIndices: nextGreen,
              foundByKey: { ...(current.game.foundByKey || {}), [uid]: nextMyFound },
              clueGiverId: nextClueGiver,
              guesserId: nextGuesser,
              turnsLeft: nextTurnsLeft,
              currentClue: null,
              guessesLeft: 0,
              lastNote: `Nice! “${pickedWord?.word}” is Green! Roles swap.`,
              log: [...prevLog, `${guesserName} found “${pickedWord?.word}” (Green ✓)`],
            },
          };
        }

        return {
          ...current,
          wordbook: addedWordbook,
          game: {
            ...current.game,
            phase: 'guess',
            pendingTile: null,
            greenIndices: nextGreen,
            foundByKey: { ...(current.game.foundByKey || {}), [uid]: nextMyFound },
            guessesLeft: remainingGuesses,
            lastNote: `Yes! “${pickedWord?.word}” is Green! You may guess again or end turn.`,
            log: [...prevLog, `${guesserName} found “${pickedWord?.word}” (Green ✓)`],
          },
        };
      }

      const nextNeutral = prevNeutral.includes(idx) ? prevNeutral : [...prevNeutral, idx];
      const nextTurnsLeft = current.game.turnsLeft - 1;
      if (nextTurnsLeft <= 0) {
        return {
          ...current,
          wordbook: addedWordbook,
          game: {
            ...current.game,
            phase: 'lost_turns',
            pendingTile: null,
            neutralByKey: { ...(current.game.neutralByKey || {}), [uid]: nextNeutral },
            turnsLeft: 0,
            lastNote: `“${pickedWord?.word}” was Neutral — out of turns!`,
            log: [...prevLog, `${guesserName} tapped “${pickedWord?.word}” (Neutral)`],
          },
        };
      }

      const targetGoal = current.game.targetsPerPlayer || targetsPerPlayer;
      const otherDone = otherFound.length >= targetGoal;
      const nextClueGiver = !otherDone ? otherUid : uid;
      const nextGuesser = nextClueGiver === uid ? otherUid : uid;
      return {
        ...current,
        wordbook: addedWordbook,
        game: {
          ...current.game,
          phase: 'clue',
          pendingTile: null,
          neutralByKey: { ...(current.game.neutralByKey || {}), [uid]: nextNeutral },
          clueGiverId: nextClueGiver,
          guesserId: nextGuesser,
          turnsLeft: nextTurnsLeft,
          currentClue: null,
          guessesLeft: 0,
          lastNote: `“${pickedWord?.word}” was Neutral for ${clueGiverName}. Turn passes!`,
          log: [...prevLog, `${guesserName} tapped “${pickedWord?.word}” (Neutral)`],
        },
      };
    });
  };

  useEffect(() => {
    if (game.phase === 'checking' && isClueGiver && game.pendingTile !== null) {
      resolvePendingTile();
    }
  }, [game.phase, isClueGiver, game.pendingTile, myKey]);

  const handleSendClue = async (e) => {
    e.preventDefault();
    const clean = clueWord.trim().split(/\s+/)[0]?.slice(0, 28) || '';
    if (!clean) return;
    setClueWord('');
    await updateRoomPublic(room.code, (current) => ({
      ...current,
      game: {
        ...current.game,
        phase: 'guess',
        currentClue: { word: clean, number: clueNum },
        guessesLeft: clueNum + 1,
        lastNote: '',
        log: [
          ...normalizeList(current.game.log),
          `${clueGiverName} gave clue: “${clean} — ${clueNum}”`,
        ],
      },
    }));
  };

  const handleTapTile = async (idx) => {
    if (game.phase !== 'guess' || !isGuesser) return;
    if (activeNeutral.includes(idx)) return;
    const alreadyFoundForCurrent = normalizeList(game.foundByKey?.[game.clueGiverId]).includes(idx);
    if (alreadyFoundForCurrent) return;

    await updateRoomPublic(room.code, (current) => ({
      ...current,
      game: {
        ...current.game,
        phase: 'checking',
        pendingTile: idx,
      },
    }));
  };

  const handleEndTurn = async () => {
    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'guess') return current;
      const nextTurnsLeft = current.game.turnsLeft - 1;
      if (nextTurnsLeft <= 0) {
        return {
          ...current,
          game: { ...current.game, phase: 'lost_turns', turnsLeft: 0 },
        };
      }
      const otherUid = current.game.guesserId;
      const currUid = current.game.clueGiverId;
      const targetGoal = current.game.targetsPerPlayer || targetsPerPlayer;
      const otherDone = normalizeList(current.game.foundByKey?.[otherUid]).length >= targetGoal;
      const nextClueGiver = !otherDone ? otherUid : currUid;
      const nextGuesser = nextClueGiver === currUid ? otherUid : currUid;
      return {
        ...current,
        game: {
          ...current.game,
          phase: 'clue',
          clueGiverId: nextClueGiver,
          guesserId: nextGuesser,
          turnsLeft: nextTurnsLeft,
          currentClue: null,
          guessesLeft: 0,
          lastNote: `${guesserName} ended their turn safely.`,
        },
      };
    });
  };

  const handleChangeCoopBoardSize = async (nextSize) => {
    const nextPreset = getPreset(nextSize);
    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'coop_setup') return current;
      const nextWords = pickFreshBatch(
        ALL_WORD_GRID_WORDS,
        nextPreset.count,
        (w) => w.word,
        'word_grid_words'
      );
      return {
        ...current,
        game: {
          ...current.game,
          boardSize: nextPreset.size,
          words: nextWords,
          targetsPerPlayer: nextPreset.coopTargets,
          trapsPerPlayer: nextPreset.coopTraps,
          startingTurns: nextPreset.coopTurns,
          turnsLeft: nextPreset.coopTurns,
        },
      };
    });
  };

  const handleBeginCoopMatch = async () => {
    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'coop_setup') return current;
      return {
        ...current,
        game: {
          ...current.game,
          phase: 'clue',
        },
      };
    });
  };

  const handlePlayAgain = async (changeSize = false) => {
    await updateRoomPublic(room.code, (current) => {
      const promoted = promoteSpectators(current);
      return {
        ...promoted,
        game: createInitialWordGridState(
          promoted.playerOrder,
          promoted.difficulty,
          null,
          current.game?.boardSize || preset.size,
          !changeSize
        ),
      };
    });
  };

  const isGameOver =
    game.phase === 'won' || game.phase === 'lost_trap' || game.phase === 'lost_turns';

  return (
    <section className="card game-stage">
      <div className="calm-stage-bar">
        <div className="calm-meta">
          <span className="calm-game-name">Word Grid · Co-op</span>
          {game.phase !== 'coop_setup' && (
            <>
              <span className="pill pill-warm">Turns Left: {game.turnsLeft}</span>
              <span className="pill pill-soft">
                Found: {p1Found.length + p2Found.length} / {targetsPerPlayer * 2}
              </span>
            </>
          )}
        </div>
        <div className="stage-actions">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setShowRules((v) => !v)}
          >
            {showRules ? 'Hide Rules' : 'Rules'}
          </button>
          <button type="button" className="btn btn-end-game btn-sm" onClick={onExitToLobby}>
            End Game
          </button>
        </div>
      </div>

      {showRules && (
        <div className="rules-box">
          <strong>Quick Rules:</strong> Each player has their own secret{' '}
          <strong>{targetsPerPlayer} Green</strong> words and{' '}
          <strong>
            {trapsPerPlayer} Trap{trapsPerPlayer > 1 ? 's' : ''}
          </strong>{' '}
          on the {preset.size}×{preset.size} board. Cards stay simple — if a card holds info for
          both sides, its background splits cleanly in half:{' '}
          <strong>Left = your click result</strong>, <strong>Right = your secret clue key</strong>.
          Find all {targetsPerPlayer * 2} greens within {startingTurns} turns to win together!
        </div>
      )}

      {game.phase === 'coop_setup' ? (
        <div className="waiting-box stack-md">
          <span className="pill pill-warm">Choose Co-op Board Size</span>
          <div className="theme-pills" style={{ justifyContent: 'center' }}>
            {[3, 4, 5].map((sz) => (
              <button
                key={sz}
                type="button"
                className={`btn ${preset.size === sz ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => handleChangeCoopBoardSize(sz)}
              >
                {BOARD_PRESETS[sz].label} ({BOARD_PRESETS[sz].count} words)
              </button>
            ))}
          </div>
          <p className="muted-text">
            <strong>{preset.label}:</strong> {preset.coopTargets} Green words &amp;{' '}
            {preset.coopTraps} Trap{preset.coopTraps > 1 ? 's' : ''} each · {preset.coopTurns} turns
            to find all {preset.coopTargets * 2} targets together.
          </p>
          <button
            type="button"
            className="btn btn-primary btn-lg"
            onClick={handleBeginCoopMatch}
          >
            Start Game
          </button>
        </div>
      ) : !myKey ? (
        <div className="waiting-box">
          <p>Preparing your secret color key…</p>
        </div>
      ) : (
        <>
          <div className="role-banner">
            <span>
              <strong>Clue Giver:</strong> {clueGiverName} {isClueGiver ? '(You)' : ''}
            </span>
            <span>
              <strong>Your Key Left:</strong> {myTargetsRemaining} green · {trapsPerPlayer} trap
              {trapsPerPlayer > 1 ? 's' : ''}
            </span>
          </div>

          {game.lastNote && <div className="notice-strip">{game.lastNote}</div>}

          <div
            className={`wg-grid ${
              words.length <= 9 ? 'wg-grid-3' : words.length >= 25 ? 'wg-grid-5' : ''
            }`}
          >
            {words.map((item, idx) => {
              const partnerGreen = partnerFound.includes(idx);
              const partnerNeu = partnerNeutral.includes(idx);
              const partnerTrapHit =
                game.trapHitIndex === idx &&
                (game.trapOwnerId ? game.trapOwnerId === partnerUid : game.clueGiverId === partnerUid);

              const myGreenFound = myFound.includes(idx);
              const myNeuFound = myNeutral.includes(idx);
              const myTrapHit =
                game.trapHitIndex === idx &&
                (game.trapOwnerId ? game.trapOwnerId === uid : game.clueGiverId === uid);
              const isMySecretGreen = myKey?.targets?.includes(idx);
              const myTraps = Array.isArray(myKey?.traps) ? myKey.traps : [myKey?.trap];
              const isMySecretTrap = myTraps.includes(idx);

              const leftColor = partnerTrapHit
                ? 'trap'
                : partnerGreen
                ? 'found'
                : partnerNeu
                ? 'neutral'
                : 'none';

              const rightColor = myTrapHit
                ? 'trap'
                : myGreenFound
                ? 'found'
                : myNeuFound
                ? 'neutral'
                : isMySecretGreen
                ? 'secret-green'
                : isMySecretTrap
                ? 'secret-trap'
                : 'none';

              const isSplit =
                leftColor !== 'none' && rightColor !== 'none' && leftColor !== rightColor;
              const solidColor = !isSplit
                ? leftColor !== 'none'
                  ? leftColor
                  : rightColor
                : 'none';

              const foundForActive = normalizeList(game.foundByKey?.[game.clueGiverId]).includes(idx);
              const clickable =
                game.phase === 'guess' &&
                isGuesser &&
                !foundForActive &&
                !activeNeutral.includes(idx);

              return (
                <div
                  key={item.word + idx}
                  className={[
                    'wg-tile',
                    'wg-color-tile',
                    clickable ? 'is-clickable' : '',
                    isSplit ? `is-split left-${leftColor} right-${rightColor}` : `solid-${solidColor}`,
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => clickable && handleTapTile(idx)}
                  role={clickable ? 'button' : undefined}
                  tabIndex={clickable ? 0 : undefined}
                  onKeyDown={(e) => e.key === 'Enter' && clickable && handleTapTile(idx)}
                >
                  <button
                    type="button"
                    className="mini-info-btn wg-corner-info"
                    title={`Meaning of ${item.word}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onInspectWord({ ...item, level: game.difficulty });
                    }}
                  >
                    ?
                  </button>
                  <span className="wg-word wg-word-plaque">{item.word}</span>
                </div>
              );
            })}
          </div>

          <div className="wg-legend muted-tiny">
            <span>
              <span className="key-dot dot-secret-green" /> Your clue green
            </span>
            <span>
              <span className="key-dot dot-found-green" /> Found green
            </span>
            <span>
              <span className="key-dot dot-neutral" /> Neutral
            </span>
            <span>
              <span className="key-dot dot-trap" /> Trap
            </span>
            <span>· Split card = Left (clicked) / Right (your key)</span>
          </div>

          {!isGameOver && game.phase === 'clue' && isClueGiver && (
            <form className="action-panel" onSubmit={handleSendClue}>
              <p className="action-prompt">
                Give a <strong>1-word English clue</strong> + how many of your Green targets it
                connects:
              </p>
              <div className="inline-form">
                <input
                  type="text"
                  className="input"
                  placeholder="One word (e.g. Ocean)"
                  maxLength={28}
                  value={clueWord}
                  onChange={(e) => setClueWord(e.target.value.replace(/\s+/g, ''))}
                  autoFocus
                />
                <select
                  className="input num-select"
                  value={clueNum}
                  onChange={(e) => setClueNum(Number(e.target.value))}
                >
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n} word{n > 1 ? 's' : ''}
                    </option>
                  ))}
                </select>
                <button type="submit" className="btn btn-primary" disabled={!clueWord.trim()}>
                  Send Clue
                </button>
              </div>
            </form>
          )}

          {!isGameOver && game.phase === 'clue' && !isClueGiver && (
            <div className="waiting-box">
              <p>
                Waiting for <strong>{clueGiverName}</strong> to give a 1-word clue…
              </p>
            </div>
          )}

          {!isGameOver && game.phase === 'guess' && game.currentClue && (
            <div className="action-panel">
              <div className="clue-spotlight">
                <span className="muted-tiny">{clueGiverName}’s clue</span>
                <div className="clue-spotlight-text">
                  “{game.currentClue.word}” — {game.currentClue.number}
                </div>
              </div>
              {isGuesser ? (
                <div className="guess-confirm">
                  <p className="action-prompt">
                    Tap tiles on the {preset.size}×{preset.size} board above ({game.guessesLeft}{' '}
                    guess{game.guessesLeft === 1 ? '' : 'es'} left this turn).
                  </p>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={handleEndTurn}>
                    Stop Guessing &amp; End Turn
                  </button>
                </div>
              ) : (
                <p className="muted-text center-text">
                  Waiting for <strong>{guesserName}</strong> to tap a word on the board…
                </p>
              )}
            </div>
          )}

          {game.phase === 'checking' && (
            <div className="waiting-box">
              <p>Checking tile against key…</p>
              {isClueGiver && (
                <button type="button" className="btn btn-primary btn-sm" onClick={resolvePendingTile}>
                  Reveal Tile
                </button>
              )}
            </div>
          )}

          {isGameOver && (
            <div className="summary-box">
              <span className={`pill ${game.phase === 'won' ? 'pill-accent' : 'pill-danger'}`}>
                {game.phase === 'won'
                  ? 'Team Victory!'
                  : game.phase === 'lost_trap'
                  ? 'Trap Triggered'
                  : 'Out of Turns'}
              </span>
              <h3 className="display-title summary-score">
                {game.phase === 'won'
                  ? 'All Green Words Found!'
                  : `${p1Found.length + p2Found.length} / ${targetsPerPlayer * 2} Targets Found`}
              </h3>
              <p className="muted-text">{game.lastNote}</p>
              <div className="summary-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => handlePlayAgain(false)}
                >
                  Play Again
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => handlePlayAgain(true)}
                >
                  Change Size
                </button>
                <button type="button" className="btn btn-secondary" onClick={onExitToLobby}>
                  Café Lounge
                </button>
              </div>
            </div>
          )}

          {log.length > 0 && (
            <div className="trail-box">
              <div className="trail-heading">Board Log</div>
              <div className="compact-log">
                {log.slice(-8).map((line, i) => (
                  <div key={i} className="muted-tiny">
                    • {line}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
