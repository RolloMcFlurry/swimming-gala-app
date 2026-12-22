/**
 * Swim Gala Timing & Scoring Engine
 * Pure functions for time parsing/formatting, Speeding Ticket checks,
 * finishing order, points calculation, judges verification & discrepancies,
 * and running team totals.
 */
(function (global) {
  'use strict';

  const MAX_TEAMS = 8;
  const MAX_LANES = 8;
  const MAX_RACES = 60;

  const STROKES = [
    'Freestyle',
    'Backstroke',
    'Breaststroke',
    'Butterfly',
    'Individual Medley',
    'Freestyle Relay',
    'Medley Relay'
  ];

  const DISTANCES = [
    '25m',
    '50m',
    '100m',
    '200m',
    '400m',
    '4x25m',
    '4x50m',
    '4x100m'
  ];

  const TEAM_COLORS = [
    '#0284c7', // Ocean Blue
    '#dc2626', // Crimson Red
    '#16a34a', // Emerald Green
    '#d97706', // Amber Gold
    '#7c3aed', // Royal Purple
    '#0d9488', // Pool Teal
    '#db2777', // Magenta Pink
    '#ea580c'  // Coral Orange
  ];

  const DQ_QUICK_REASONS = [
    'False start',
    'Early takeover (relay)',
    'One-hand touch (fly/breast)',
    'Illegal kick',
    'Not on back at finish',
    'Did not finish',
    'Pulled on lane rope'
  ];

  /**
   * Parse time string in MM:SS.ms format OR separator-free digit shorthand.
   * Accepted formats:
   * - Full/short standard: MM:SS.ms or M:SS.ms (e.g. "01:24.36", "0:34.05")
   * - Pure digits (3–6 digits, right-to-left MM SS ms):
   *     "012436" -> "01:24.36"
   *     "23546"  -> "02:35.46"
   *     "3425"   -> "00:34.25"
   *     "945"    -> "00:09.45"
   * - Partial separators:
   *     "34.25" / "9.85" / "124.36" -> "00:34.25" / "00:09.85" / "01:24.36"
   *     "1:2436" / "01:2436"        -> "01:24.36"
   * Returns { valid: boolean, ms: number|null, normalized: string, error: string|null }.
   */
  function parseTime(input) {
    if (input === null || input === undefined) {
      return { valid: true, ms: null, normalized: '', error: null };
    }
    const raw = String(input).trim();
    if (raw === '') {
      return { valid: true, ms: null, normalized: '', error: null };
    }

    let minStr = '';
    let secStr = '';
    let fracStr = '';

    // Case 1: Pure digits without ":" or "." (e.g. 012436 -> 01:24.36, 23546 -> 02:35.46, 3425 -> 00:34.25)
    if (/^\d+$/.test(raw)) {
      if (raw.length < 3) {
        return {
          valid: false,
          ms: null,
          normalized: raw,
          error: 'Enter MM:SS.ms (e.g. 01:24.36) or 3–6 digits (e.g. 3425, 23546, 012436)'
        };
      }
      if (raw.length > 6) {
        return {
          valid: false,
          ms: null,
          normalized: raw,
          error: 'Too many digits — enter up to 6 digits (e.g. 012436 or 23546)'
        };
      }
      const padded = raw.padStart(6, '0');
      minStr = padded.slice(0, 2);
      secStr = padded.slice(2, 4);
      fracStr = padded.slice(4, 6);
    } else if (raw.includes(':')) {
      const colonParts = raw.split(':');
      if (colonParts.length !== 2) {
        return {
          valid: false,
          ms: null,
          normalized: raw,
          error: 'Use MM:SS.ms format with "." before milliseconds (e.g. 01:24.36)'
        };
      }

      minStr = colonParts[0].trim();
      const rest = colonParts[1].trim();

      if (rest.includes('.')) {
        const secDotParts = rest.split('.');
        if (secDotParts.length !== 2) {
          return {
            valid: false,
            ms: null,
            normalized: raw,
            error: 'Separate seconds and milliseconds with a single "." (e.g. 01:24.36)'
          };
        }
        secStr = secDotParts[0].trim();
        fracStr = secDotParts[1].trim();
      } else if (/^\d{4}$/.test(rest)) {
        // Shorthand like "1:2436" -> "01:24.36"
        secStr = rest.slice(0, 2);
        fracStr = rest.slice(2, 4);
      } else {
        return {
          valid: false,
          ms: null,
          normalized: raw,
          error: 'Separate seconds and milliseconds with a dot (e.g. 00:34.25)'
        };
      }
    } else if (raw.includes('.')) {
      // Shorthand without colon: "34.25" -> "00:34.25", "9.85" -> "00:09.85", "124.36" -> "01:24.36"
      const dotParts = raw.split('.');
      if (dotParts.length !== 2) {
        return {
          valid: false,
          ms: null,
          normalized: raw,
          error: 'Use MM:SS.ms format (e.g. 00:34.25)'
        };
      }
      const leftDigits = dotParts[0].trim();
      fracStr = dotParts[1].trim();

      if (!/^\d{1,4}$/.test(leftDigits)) {
        return {
          valid: false,
          ms: null,
          normalized: raw,
          error: 'Invalid minutes/seconds before "." (e.g. 34.25 or 01:24.36)'
        };
      }
      if (leftDigits.length <= 2) {
        minStr = '00';
        secStr = leftDigits;
      } else {
        minStr = leftDigits.slice(0, leftDigits.length - 2);
        secStr = leftDigits.slice(-2);
      }
    } else {
      return {
        valid: false,
        ms: null,
        normalized: raw,
        error: 'Use MM:SS.ms (e.g. 01:24.36) or digits only (e.g. 23546, 012436)'
      };
    }

    if (!/^\d{1,2}$/.test(minStr)) {
      return {
        valid: false,
        ms: null,
        normalized: raw,
        error: 'Minutes must be 1–2 digits (00–99)'
      };
    }
    if (!/^\d{1,2}$/.test(secStr)) {
      return {
        valid: false,
        ms: null,
        normalized: raw,
        error: 'Seconds must be 2 digits (00–59)'
      };
    }
    if (!/^\d{2}$/.test(fracStr)) {
      return {
        valid: false,
        ms: null,
        normalized: raw,
        error: 'Milliseconds must be 2 digits after "." (00–99), e.g. 00:34.25'
      };
    }

    const mins = parseInt(minStr, 10);
    const secs = parseInt(secStr, 10);
    const frac = parseInt(fracStr, 10);

    if (secs > 59) {
      return {
        valid: false,
        ms: null,
        normalized: raw,
        error: 'Seconds must be between 00 and 59'
      };
    }
    if (frac > 99) {
      return {
        valid: false,
        ms: null,
        normalized: raw,
        error: 'Milliseconds must be between 00 and 99'
      };
    }

    // Store internally in milliseconds (2-digit hundredths * 10)
    const totalMs = mins * 60000 + secs * 1000 + frac * 10;
    if (totalMs <= 0) {
      return {
        valid: false,
        ms: null,
        normalized: raw,
        error: 'Time must be greater than 00:00.00'
      };
    }

    return {
      valid: true,
      ms: totalMs,
      normalized: formatTimeMs(totalMs),
      error: null
    };
  }

  /**
   * Format milliseconds to MM:SS.ms (2-digit fractional) string.
   */
  function formatTimeMs(totalMs) {
    if (totalMs === null || totalMs === undefined || !Number.isFinite(totalMs) || totalMs < 0) {
      return '';
    }
    const totalHundredths = Math.round(totalMs / 10);
    const mins = Math.floor(totalHundredths / 6000);
    const secs = Math.floor((totalHundredths % 6000) / 100);
    const frac = totalHundredths % 100;
    return (
      String(mins).padStart(2, '0') +
      ':' +
      String(secs).padStart(2, '0') +
      '.' +
      String(frac).padStart(2, '0')
    );
  }

  /**
   * Format a delta in milliseconds (e.g. -00:00.35).
   */
  function formatDeltaMs(deltaMs) {
    if (deltaMs === null || deltaMs === undefined || !Number.isFinite(deltaMs)) return '';
    const sign = deltaMs < 0 ? '-' : '+';
    return sign + formatTimeMs(Math.abs(deltaMs));
  }

  /**
   * Format ordinal (1st, 2nd, 3rd, 4th...).
   */
  function formatOrdinal(n) {
    if (!n || !Number.isFinite(n)) return '—';
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }

  /**
   * Format points cleanly (integers without .0, half-points like 5.5).
   */
  function formatPoints(pts) {
    if (pts === null || pts === undefined || !Number.isFinite(pts)) return '0';
    return Number.isInteger(pts) ? String(pts) : String(Math.round(pts * 100) / 100);
  }

  /**
   * Resolve lane-to-team mapping for a specific race, falling back to gala defaults.
   */
  function getRaceLaneTeamId(gala, race, laneNum) {
    const key = String(laneNum);
    if (race && race.laneAssignments && Object.prototype.hasOwnProperty.call(race.laneAssignments, key)) {
      return race.laneAssignments[key] || '';
    }
    if (gala && gala.laneAssignments && Object.prototype.hasOwnProperty.call(gala.laneAssignments, key)) {
      return gala.laneAssignments[key] || '';
    }
    return '';
  }

  /**
   * Assign places and points to a list of sorted items with tie support.
   * Each item has { lane, sortValue, eligible }.
   *
   * Scoring Modes:
   * - 'move_up' (default, standard Speeding Ticket gala rule):
   *     ST, DQ, and NS lanes get 0 points and no scoring rank, but all
   *     participating lanes (including ST, DQ, and NS) count toward `laneTotal`.
   *     Eligible lanes are ranked 1st, 2nd, 3rd... by sortValue ascending.
   *     1st eligible gets `laneTotal` points, 2nd gets `laneTotal - 1`, etc.
   * - 'forfeit_slot':
   *     All lanes with a sortValue are ordered 1st..N; ST/DQ lanes occupy their
   *     finishing slot (forfeiting those points -> 0 pts), while eligible lanes
   *     keep the points for their raw finishing slot.
   *
   * Tie handling:
   * - 'split' (default): tied places split the sum of points for the spanned places.
   * - 'equal': tied places all receive the top place's points.
   */
  function computePlacesAndPoints(items, laneTotal, options) {
    const scoringMode = (options && options.scoringMode) || 'move_up';
    const tieMode = (options && options.tieMode) || 'split';
    const result = {}; // lane -> { place, points, isTied }

    if (laneTotal <= 0) {
      return result;
    }

    const pool =
      scoringMode === 'forfeit_slot'
        ? items.filter((item) => item.sortValue !== null && item.sortValue !== undefined)
        : items.filter((item) => item.eligible && item.sortValue !== null && item.sortValue !== undefined);

    pool.sort((a, b) => a.sortValue - b.sortValue);

    let idx = 0;
    while (idx < pool.length) {
      const val = pool[idx].sortValue;
      let end = idx + 1;
      while (end < pool.length && pool[end].sortValue === val) {
        end++;
      }

      const tiedGroup = pool.slice(idx, end);
      const place = idx + 1; // 1-based place
      const isTied = tiedGroup.length > 1;

      let groupPoints;
      if (tieMode === 'equal') {
        groupPoints = Math.max(0, laneTotal - (place - 1));
      } else {
        // Split points across places [place .. place + tiedGroup.length - 1]
        let sumPts = 0;
        for (let p = place; p < place + tiedGroup.length; p++) {
          sumPts += Math.max(0, laneTotal - (p - 1));
        }
        groupPoints = Math.round((sumPts / tiedGroup.length) * 100) / 100;
      }

      for (const item of tiedGroup) {
        if (item.eligible) {
          result[item.lane] = {
            place,
            points: groupPoints,
            isTied
          };
        } else {
          // Only reached in 'forfeit_slot' mode for ST/DQ lanes
          result[item.lane] = {
            place: null,
            rawPlace: place,
            points: 0,
            isTied: false
          };
        }
      }

      idx = end;
    }

    return result;
  }

  /**
   * Calculate full results for a single race:
   * - Per-lane parsed time, ST flag, DQ flag, NS flag
   * - Lane total / entry count (includes ST, DQ, and NS; excludes unassigned empty lanes)
   * - Timekeeper finishing order and points
   * - Judges finishing order, ST/DQ-adjusted points, and discrepancy analysis
   */
  function calculateRace(gala, race) {
    const laneCount = Math.min(MAX_LANES, Math.max(1, Number(gala.laneCount) || 6));
    const scoringOptions = {
      scoringMode: (gala.settings && gala.settings.scoringMode) || 'move_up',
      tieMode: (gala.settings && gala.settings.tieMode) || 'split'
    };

    const stParsed = parseTime(race.speedingTicketTime);
    const stMs = stParsed.valid ? stParsed.ms : null;

    const lanes = [];
    const teamMap = {};
    (gala.teams || []).forEach((t) => {
      teamMap[t.id] = t;
    });

    // Step 1: Collect lane data & evaluate Speeding Ticket
    for (let laneNum = 1; laneNum <= laneCount; laneNum++) {
      const key = String(laneNum);
      const teamId = getRaceLaneTeamId(gala, race, laneNum);
      const team = teamId ? teamMap[teamId] || null : null;
      const entry = (race.entries && race.entries[key]) || {
        timeStr: '',
        isNS: false,
        isDQ: false,
        dqReason: ''
      };

      const isAssigned = Boolean(team);
      const isNS = Boolean(entry.isNS);
      const isDQ = !isNS && Boolean(entry.isDQ);
      const dqReason = isDQ ? String(entry.dqReason || '').trim() : '';

      const parsedTime = isNS ? { valid: true, ms: null, normalized: '', error: null } : parseTime(entry.timeStr);
      const timeMs = parsedTime.valid ? parsedTime.ms : null;

      // Speeding Ticket: any non-NS lane with a valid time strictly faster than the race's ST time
      const isST = !isNS && timeMs !== null && stMs !== null && timeMs < stMs;
      const stDiffMs = !isNS && timeMs !== null && stMs !== null ? timeMs - stMs : null;

      // A lane is participating if assigned to a team (or has an explicit entry)
      const isParticipating = isAssigned || timeMs !== null || isDQ || isNS;
      const isEntry = isParticipating && !isNS;

      const rawJudgeVal =
        race.judgesOrder && race.judgesOrder[key] !== undefined && race.judgesOrder[key] !== null && race.judgesOrder[key] !== ''
          ? Number(race.judgesOrder[key])
          : null;
      const judgeInputPlace = !isNS && Number.isInteger(rawJudgeVal) && rawJudgeVal >= 1 ? rawJudgeVal : null;

      lanes.push({
        lane: laneNum,
        teamId: team ? team.id : '',
        teamName: team ? team.name : 'Unassigned',
        teamColor: team ? team.color : '#94a3b8',
        isAssigned,
        isParticipating,
        isEntry,
        isNS,
        isDQ,
        dqReason,
        timeStr: entry.timeStr || '',
        timeMs,
        timeValid: parsedTime.valid,
        timeError: parsedTime.error,
        isST,
        stDiffMs,
        // Timekeeper outputs (filled below)
        rawTimePlace: null,
        place: null,
        isTied: false,
        points: 0,
        // Judges outputs (filled below)
        judgeInputPlace,
        judgePlace: null,
        judgeIsTied: false,
        judgePoints: 0,
        // Discrepancy outputs
        hasDiscrepancy: false,
        discrepancyDetails: []
      });
    }

    // Lane total includes ST, DQ, and NS (all participating lanes in the race)
    const entryCount = lanes.filter((l) => l.isParticipating).length;
    const starterCount = lanes.filter((l) => l.isEntry).length;
    const nsCount = lanes.filter((l) => l.isParticipating && l.isNS).length;
    const dqCount = lanes.filter((l) => l.isEntry && l.isDQ).length;
    const stCount = lanes.filter((l) => l.isEntry && l.isST).length;
    const timedCount = lanes.filter((l) => l.isEntry && l.timeMs !== null).length;
    const missingCount = lanes.filter((l) => l.isEntry && l.timeMs === null && !l.isDQ).length;
    const invalidTimeCount = lanes.filter((l) => l.isEntry && !l.timeValid).length;

    // Step 2: Raw time order across all timed non-NS lanes (useful for display & judge comparison)
    const timedLanes = lanes
      .filter((l) => l.isEntry && l.timeMs !== null)
      .slice()
      .sort((a, b) => a.timeMs - b.timeMs);

    let rIdx = 0;
    while (rIdx < timedLanes.length) {
      const t = timedLanes[rIdx].timeMs;
      let rEnd = rIdx + 1;
      while (rEnd < timedLanes.length && timedLanes[rEnd].timeMs === t) {
        rEnd++;
      }
      for (let k = rIdx; k < rEnd; k++) {
        timedLanes[k].rawTimePlace = rIdx + 1;
      }
      rIdx = rEnd;
    }

    // Step 3: Main Timekeeper Finishing Order & Points (after ST & DQ)
    const timeScoringInput = lanes.map((l) => ({
      lane: l.lane,
      sortValue: l.isEntry ? l.timeMs : null,
      eligible: l.isEntry && !l.isDQ && !l.isST && l.timeMs !== null
    }));
    const timeScores = computePlacesAndPoints(timeScoringInput, entryCount, scoringOptions);

    for (const laneObj of lanes) {
      const scored = timeScores[laneObj.lane];
      if (scored) {
        laneObj.place = scored.place;
        laneObj.isTied = Boolean(scored.isTied);
        laneObj.points = scored.points;
      } else {
        laneObj.place = null;
        laneObj.isTied = false;
        laneObj.points = 0;
      }
    }

    // Step 4: Judges Finishing Order, ST/DQ-adjusted Points & Discrepancies
    const hasJudgesOrder = lanes.some((l) => l.judgeInputPlace !== null);
    let discrepancyCount = 0;
    const discrepancies = [];

    if (hasJudgesOrder) {
      const judgeScoringInput = lanes.map((l) => ({
        lane: l.lane,
        sortValue: l.isEntry ? l.judgeInputPlace : null,
        eligible: l.isEntry && !l.isDQ && !l.isST && l.judgeInputPlace !== null
      }));
      const judgeScores = computePlacesAndPoints(judgeScoringInput, entryCount, scoringOptions);

      // Compute normalized raw judge order (1..k across all lanes with a judgeInputPlace)
      const judgedLanes = lanes
        .filter((l) => l.isEntry && l.judgeInputPlace !== null)
        .slice()
        .sort((a, b) => a.judgeInputPlace - b.judgeInputPlace);

      const normalizedJudgeRawPlace = {};
      let jIdx = 0;
      while (jIdx < judgedLanes.length) {
        const jp = judgedLanes[jIdx].judgeInputPlace;
        let jEnd = jIdx + 1;
        while (jEnd < judgedLanes.length && judgedLanes[jEnd].judgeInputPlace === jp) {
          jEnd++;
        }
        for (let k = jIdx; k < jEnd; k++) {
          normalizedJudgeRawPlace[judgedLanes[k].lane] = jIdx + 1;
        }
        jIdx = jEnd;
      }

      for (const laneObj of lanes) {
        const jScored = judgeScores[laneObj.lane];
        if (jScored) {
          laneObj.judgePlace = jScored.place;
          laneObj.judgeIsTied = Boolean(jScored.isTied);
          laneObj.judgePoints = jScored.points;
        } else {
          laneObj.judgePlace = null;
          laneObj.judgeIsTied = false;
          laneObj.judgePoints = 0;
        }

        if (!laneObj.isEntry) continue;

        const details = [];
        // Compare eligible scoring places
        if (laneObj.place !== laneObj.judgePlace) {
          // Only flag if at least one of them has a place or judge order was entered for this lane
          if (laneObj.place !== null || laneObj.judgePlace !== null) {
            details.push(
              `Scoring place mismatch: Times ${formatOrdinal(laneObj.place)} vs Judges ${formatOrdinal(laneObj.judgePlace)}`
            );
          }
        }
        // Compare points
        if (laneObj.points !== laneObj.judgePoints) {
          details.push(
            `Points mismatch: Times ${formatPoints(laneObj.points)} pts vs Judges ${formatPoints(laneObj.judgePoints)} pts`
          );
        }
        // Also check raw finish order mismatch for ST/DQ lanes if judges entered positions for all starters
        const normJudgeRaw = normalizedJudgeRawPlace[laneObj.lane] || null;
        if (
          details.length === 0 &&
          (laneObj.isST || laneObj.isDQ) &&
          laneObj.rawTimePlace !== null &&
          normJudgeRaw !== null &&
          judgedLanes.length === timedLanes.length &&
          laneObj.rawTimePlace !== normJudgeRaw
        ) {
          details.push(
            `Wall-touch order mismatch (${laneObj.isDQ ? 'DQ' : 'ST'}): Times ${formatOrdinal(laneObj.rawTimePlace)} vs Judges ${formatOrdinal(normJudgeRaw)}`
          );
        }

        if (details.length > 0) {
          laneObj.hasDiscrepancy = true;
          laneObj.discrepancyDetails = details;
          discrepancyCount++;
          discrepancies.push({
            lane: laneObj.lane,
            teamId: laneObj.teamId,
            teamName: laneObj.teamName,
            timePlace: laneObj.place,
            judgePlace: laneObj.judgePlace,
            timePoints: laneObj.points,
            judgePoints: laneObj.judgePoints,
            details
          });
        }
      }
    }

    const isComplete =
      entryCount > 0 &&
      missingCount === 0 &&
      invalidTimeCount === 0 &&
      (timedCount > 0 || dqCount > 0);

    const hasAnyData = timedCount > 0 || dqCount > 0 || nsCount > 0;

    return {
      raceId: race.id,
      raceNumber: race.number,
      stMs,
      stValid: stParsed.valid,
      stError: stParsed.error,
      entryCount,
      starterCount,
      nsCount,
      dqCount,
      stCount,
      timedCount,
      missingCount,
      invalidTimeCount,
      isComplete,
      hasAnyData,
      hasJudgesOrder,
      discrepancyCount,
      discrepancies,
      lanes
    };
  }

  /**
   * Calculate full gala standings and race-by-race totals.
   * Running team totals update automatically from every race.
   */
  function calculateGala(gala) {
    const teams = gala.teams || [];
    const races = gala.races || [];

    const teamStats = {};
    teams.forEach((t) => {
      teamStats[t.id] = {
        teamId: t.id,
        name: t.name,
        color: t.color,
        points: 0,
        judgesPoints: 0, // Points using judges order where entered, else timekeeper points
        racesScored: 0,
        firstPlaces: 0,
        stCount: 0,
        dqCount: 0,
        nsCount: 0,
        racePoints: {} // raceId -> points
      };
    });

    const raceResults = {};
    let completedRaces = 0;
    let totalDiscrepancies = 0;
    let racesWithDiscrepancies = 0;
    let judgesVerifiedRaces = 0;
    const dqLog = [];
    const stLog = [];

    for (const race of races) {
      const calc = calculateRace(gala, race);
      raceResults[race.id] = calc;

      if (calc.isComplete) completedRaces++;
      if (calc.hasJudgesOrder) {
        if (calc.discrepancyCount > 0) {
          racesWithDiscrepancies++;
          totalDiscrepancies += calc.discrepancyCount;
        } else {
          judgesVerifiedRaces++;
        }
      }

      const raceTeamPts = {};
      const raceTeamScored = {};

      for (const lane of calc.lanes) {
        if (!lane.teamId || !teamStats[lane.teamId]) continue;
        const ts = teamStats[lane.teamId];

        ts.points = Math.round((ts.points + lane.points) * 100) / 100;
        const effectiveJudgePts = calc.hasJudgesOrder ? lane.judgePoints : lane.points;
        ts.judgesPoints = Math.round((ts.judgesPoints + effectiveJudgePts) * 100) / 100;

        raceTeamPts[lane.teamId] = Math.round(((raceTeamPts[lane.teamId] || 0) + lane.points) * 100) / 100;

        if (lane.timeMs !== null || lane.isDQ) {
          raceTeamScored[lane.teamId] = true;
        }
        if (lane.place === 1) ts.firstPlaces++;
        if (lane.isST) {
          ts.stCount++;
          stLog.push({
            raceId: race.id,
            raceNumber: race.number,
            raceLabel: formatRaceLabel(race),
            lane: lane.lane,
            teamId: lane.teamId,
            teamName: lane.teamName,
            teamColor: lane.teamColor,
            timeStr: formatTimeMs(lane.timeMs),
            stTimeStr: formatTimeMs(calc.stMs),
            diffStr: formatDeltaMs(lane.stDiffMs)
          });
        }
        if (lane.isDQ) {
          ts.dqCount++;
          dqLog.push({
            raceId: race.id,
            raceNumber: race.number,
            raceLabel: formatRaceLabel(race),
            lane: lane.lane,
            teamId: lane.teamId,
            teamName: lane.teamName,
            teamColor: lane.teamColor,
            timeStr: lane.timeMs !== null ? formatTimeMs(lane.timeMs) : 'No time',
            reason: lane.dqReason || 'No reason provided'
          });
        }
        if (lane.isNS) ts.nsCount++;
      }

      Object.keys(raceTeamPts).forEach((tid) => {
        if (teamStats[tid]) {
          teamStats[tid].racePoints[race.id] = raceTeamPts[tid];
          if (raceTeamScored[tid]) {
            teamStats[tid].racesScored++;
          }
        }
      });
    }

    // Build sorted leaderboard with tie-aware ranks
    const standings = Object.values(teamStats).sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.firstPlaces !== a.firstPlaces) return b.firstPlaces - a.firstPlaces;
      return a.name.localeCompare(b.name);
    });

    let sIdx = 0;
    while (sIdx < standings.length) {
      const pts = standings[sIdx].points;
      let sEnd = sIdx + 1;
      while (sEnd < standings.length && standings[sEnd].points === pts) {
        sEnd++;
      }
      const isTied = sEnd - sIdx > 1;
      for (let k = sIdx; k < sEnd; k++) {
        standings[k].rank = sIdx + 1;
        standings[k].isTied = isTied;
      }
      sIdx = sEnd;
    }

    return {
      standings,
      teamStats,
      raceResults,
      summary: {
        totalRaces: races.length,
        completedRaces,
        judgesVerifiedRaces,
        racesWithDiscrepancies,
        totalDiscrepancies,
        totalSTs: stLog.length,
        totalDQs: dqLog.length
      },
      dqLog,
      stLog
    };
  }

  function formatRaceLabel(race) {
    const base = `${race.distance || ''} ${race.stroke || ''}`.trim();
    if (race.title && race.title.trim()) {
      return `${race.title.trim()} — ${base}`;
    }
    return base || `Race ${race.number}`;
  }

  global.GalaEngine = {
    MAX_TEAMS,
    MAX_LANES,
    MAX_RACES,
    STROKES,
    DISTANCES,
    TEAM_COLORS,
    DQ_QUICK_REASONS,
    parseTime,
    formatTimeMs,
    formatDeltaMs,
    formatOrdinal,
    formatPoints,
    getRaceLaneTeamId,
    computePlacesAndPoints,
    calculateRace,
    calculateGala,
    formatRaceLabel
  };
})(typeof window !== 'undefined' ? window : globalThis);
