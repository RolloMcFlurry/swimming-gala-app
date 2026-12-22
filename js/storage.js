/**
 * Swim Gala Storage, Export/Import & Sample Gala Builder
 * Persists all galas locally in browser localStorage.
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'swim_gala_timer_state_v1';

  function uid(prefix) {
    return (
      (prefix || 'id') +
      '_' +
      Date.now().toString(36) +
      '_' +
      Math.random().toString(36).slice(2, 8)
    );
  }

  function todayIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function createEmptyGala(name, date) {
    const colors = global.GalaEngine.TEAM_COLORS;
    const teams = [
      { id: uid('team'), name: 'Team 1', color: colors[0] },
      { id: uid('team'), name: 'Team 2', color: colors[1] },
      { id: uid('team'), name: 'Team 3', color: colors[2] },
      { id: uid('team'), name: 'Team 4', color: colors[3] }
    ];
    const laneAssignments = {
      '1': teams[0].id,
      '2': teams[1].id,
      '3': teams[2].id,
      '4': teams[3].id,
      '5': '',
      '6': ''
    };
    return {
      id: uid('gala'),
      name: name || 'New Swimming Gala',
      date: date || todayIso(),
      laneCount: 6,
      teams,
      laneAssignments,
      settings: {
        scoringMode: 'move_up', // 'move_up' | 'forfeit_slot'
        tieMode: 'split'        // 'split' | 'equal'
      },
      races: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  }

  function createRace(number, opts) {
    const o = opts || {};
    return {
      id: uid('race'),
      number,
      title: o.title || '',
      stroke: o.stroke || 'Freestyle',
      distance: o.distance || '50m',
      speedingTicketTime: o.speedingTicketTime || '',
      laneAssignments: o.laneAssignments ? Object.assign({}, o.laneAssignments) : null,
      entries: o.entries || {},
      judgesOrder: o.judgesOrder || {},
      judgesNotes: o.judgesNotes || ''
    };
  }

  /**
   * Build a realistic sample gala showcasing:
   * - 6 teams across 6 lanes
   * - Normal race with verified matching Judges order
   * - Race with Speeding Ticket (ST), DQ with reason, and NS
   * - Race with a Judges Discrepancy (swapped 2nd/3rd place) ready to inspect or resolve
   * - Upcoming blank races ready for live time entry
   */
  function createSampleGala() {
    const colors = global.GalaEngine.TEAM_COLORS;
    const teams = [
      { id: 't_dolphins', name: 'City Dolphins', color: colors[0] },
      { id: 't_sharks', name: 'Harbour Sharks', color: colors[1] },
      { id: 't_otters', name: 'River Otters', color: colors[2] },
      { id: 't_marlins', name: 'Blue Marlins', color: colors[3] },
      { id: 't_orcas', name: 'Coastal Orcas', color: colors[4] },
      { id: 't_seals', name: 'Bay Seals', color: colors[5] }
    ];

    const laneAssignments = {
      '1': 't_dolphins',
      '2': 't_sharks',
      '3': 't_otters',
      '4': 't_marlins',
      '5': 't_orcas',
      '6': 't_seals'
    };

    const races = [
      {
        id: 'sample_r1',
        number: 1,
        title: 'Girls U11',
        stroke: 'Freestyle',
        distance: '50m',
        speedingTicketTime: '00:34.00',
        laneAssignments: null,
        entries: {
          '1': { timeStr: '00:36.42', isNS: false, isDQ: false, dqReason: '' },
          '2': { timeStr: '00:35.18', isNS: false, isDQ: false, dqReason: '' },
          '3': { timeStr: '00:33.65', isNS: false, isDQ: false, dqReason: '' }, // ST! Faster than 00:34.00
          '4': { timeStr: '00:37.91', isNS: false, isDQ: false, dqReason: '' },
          '5': { timeStr: '00:35.89', isNS: false, isDQ: false, dqReason: '' },
          '6': { timeStr: '', isNS: true, isDQ: false, dqReason: '' } // NS (0 pts, still counted in 6-lane total)
        },
        judgesOrder: {
          '1': 4,
          '2': 2,
          '3': 1,
          '4': 5,
          '5': 3
        },
        judgesNotes: 'Clean finish; Lane 3 confirmed ST on stopwatch.'
      },
      {
        id: 'sample_r2',
        number: 2,
        title: 'Boys U11',
        stroke: 'Breaststroke',
        distance: '50m',
        speedingTicketTime: '00:42.50',
        laneAssignments: null,
        entries: {
          '1': { timeStr: '00:45.12', isNS: false, isDQ: false, dqReason: '' },
          '2': { timeStr: '00:44.85', isNS: false, isDQ: false, dqReason: '' },
          '3': { timeStr: '00:44.92', isNS: false, isDQ: false, dqReason: '' },
          '4': { timeStr: '00:43.61', isNS: false, isDQ: true, dqReason: 'One-hand touch at finish' },
          '5': { timeStr: '00:46.40', isNS: false, isDQ: false, dqReason: '' },
          '6': { timeStr: '00:47.05', isNS: false, isDQ: false, dqReason: '' }
        },
        // Intentional discrepancy between Lane 2 (00:44.85) and Lane 3 (00:44.92)
        judgesOrder: {
          '1': 4,
          '2': 3,
          '3': 2,
          '4': 1,
          '5': 5,
          '6': 6
        },
        judgesNotes: 'Finish judges called Lane 3 narrowly ahead of Lane 2 at the wall.'
      },
      {
        id: 'sample_r3',
        number: 3,
        title: 'Girls U13',
        stroke: 'Backstroke',
        distance: '50m',
        speedingTicketTime: '00:36.00',
        laneAssignments: null,
        entries: {
          '1': { timeStr: '00:38.21', isNS: false, isDQ: false, dqReason: '' },
          '2': { timeStr: '00:37.54', isNS: false, isDQ: false, dqReason: '' },
          '3': { timeStr: '00:39.10', isNS: false, isDQ: false, dqReason: '' },
          '4': { timeStr: '00:36.88', isNS: false, isDQ: false, dqReason: '' },
          '5': { timeStr: '00:38.21', isNS: false, isDQ: false, dqReason: '' }, // Tie with Lane 1!
          '6': { timeStr: '00:40.02', isNS: false, isDQ: false, dqReason: '' }
        },
        judgesOrder: {},
        judgesNotes: ''
      },
      {
        id: 'sample_r4',
        number: 4,
        title: 'Boys U13',
        stroke: 'Butterfly',
        distance: '50m',
        speedingTicketTime: '00:35.50',
        laneAssignments: null,
        entries: {},
        judgesOrder: {},
        judgesNotes: ''
      },
      {
        id: 'sample_r5',
        number: 5,
        title: 'Open Mixed',
        stroke: 'Freestyle Relay',
        distance: '4x25m',
        speedingTicketTime: '00:58.00',
        laneAssignments: null,
        entries: {},
        judgesOrder: {},
        judgesNotes: ''
      }
    ];

    return {
      id: 'sample_gala_demo',
      name: 'Autumn Junior Club Gala (Sample)',
      date: todayIso(),
      laneCount: 6,
      teams,
      laneAssignments,
      settings: {
        scoringMode: 'move_up',
        tieMode: 'split'
      },
      races,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  }

  function migrateLegacyTimeStr(str) {
    if (!str || typeof str !== 'string') return str;
    const m = str.trim().match(/^(\d{1,2}):(\d{2}):(\d{3})$/);
    if (!m) return str;
    const totalMs = parseInt(m[1], 10) * 60000 + parseInt(m[2], 10) * 1000 + parseInt(m[3], 10);
    return global.GalaEngine.formatTimeMs(totalMs);
  }

  function migrateStateTimes(state) {
    let changed = false;
    (state.galas || []).forEach((gala) => {
      (gala.races || []).forEach((race) => {
        if (race.speedingTicketTime) {
          const nextSt = migrateLegacyTimeStr(race.speedingTicketTime);
          if (nextSt !== race.speedingTicketTime) {
            race.speedingTicketTime = nextSt;
            changed = true;
          }
        }
        if (race.entries) {
          Object.keys(race.entries).forEach((k) => {
            const entry = race.entries[k];
            if (entry && entry.timeStr) {
              const nextT = migrateLegacyTimeStr(entry.timeStr);
              if (nextT !== entry.timeStr) {
                entry.timeStr = nextT;
                changed = true;
              }
            }
          });
        }
      });
    });
    return changed;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.galas) && parsed.galas.length > 0) {
          if (migrateStateTimes(parsed)) {
            saveState(parsed);
          }
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Could not load saved state:', e);
    }

    const demo = createSampleGala();
    const initial = {
      activeGalaId: demo.id,
      galas: [demo]
    };
    saveState(initial);
    return initial;
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      console.error('Failed to save gala state:', e);
      return false;
    }
  }

  function exportGalaJson(gala) {
    const payload = {
      format: 'swim-gala-timer-v1',
      exportedAt: new Date().toISOString(),
      gala
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    triggerDownload(blob, sanitizeFilename(gala.name || 'gala') + '.json');
  }

  function exportGalaCsv(gala) {
    const E = global.GalaEngine;
    const calc = E.calculateGala(gala);
    const rows = [
      [
        'Race #',
        'Event',
        'Distance',
        'Stroke',
        'Speeding Ticket',
        'Entries',
        'Lane',
        'Team',
        'Time (MM:SS.ms)',
        'NS',
        'ST',
        'DQ',
        'DQ Reason',
        'Time Place',
        'Time Points',
        'Judges Place (Input)',
        'Judges Place (Scoring)',
        'Judges Points',
        'Discrepancy'
      ]
    ];

    for (const race of gala.races) {
      const rc = calc.raceResults[race.id];
      for (const lane of rc.lanes) {
        if (!lane.isParticipating) continue;
        rows.push([
          race.number,
          race.title || '',
          race.distance || '',
          race.stroke || '',
          race.speedingTicketTime || '',
          rc.entryCount,
          lane.lane,
          lane.teamName,
          lane.isNS ? 'NS' : lane.timeMs !== null ? E.formatTimeMs(lane.timeMs) : lane.timeStr,
          lane.isNS ? 'YES' : '',
          lane.isST ? 'YES' : '',
          lane.isDQ ? 'YES' : '',
          lane.dqReason || '',
          lane.place !== null ? lane.place : '',
          E.formatPoints(lane.points),
          lane.judgeInputPlace !== null ? lane.judgeInputPlace : '',
          lane.judgePlace !== null ? lane.judgePlace : '',
          rc.hasJudgesOrder ? E.formatPoints(lane.judgePoints) : '',
          lane.hasDiscrepancy ? lane.discrepancyDetails.join('; ') : ''
        ]);
      }
    }

    rows.push([]);
    rows.push(['TEAM STANDINGS']);
    rows.push(['Rank', 'Team', 'Total Points (Times)', 'Total Points (Judges)', '1st Places', 'STs', 'DQs', 'NS']);
    for (const t of calc.standings) {
      rows.push([
        t.isTied ? '=' + t.rank : t.rank,
        t.name,
        E.formatPoints(t.points),
        E.formatPoints(t.judgesPoints),
        t.firstPlaces,
        t.stCount,
        t.dqCount,
        t.nsCount
      ]);
    }

    const csvText = rows
      .map((row) =>
        row
          .map((cell) => {
            const s = String(cell === null || cell === undefined ? '' : cell);
            return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
          })
          .join(',')
      )
      .join('\r\n');

    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    triggerDownload(blob, sanitizeFilename(gala.name || 'gala') + '_results.csv');
  }

  function sanitizeFilename(name) {
    return (
      String(name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'swim_gala'
    );
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
  }

  global.GalaStorage = {
    uid,
    todayIso,
    createEmptyGala,
    createRace,
    createSampleGala,
    loadState,
    saveState,
    exportGalaJson,
    exportGalaCsv
  };
})(typeof window !== 'undefined' ? window : globalThis);
