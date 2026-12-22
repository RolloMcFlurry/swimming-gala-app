/**
 * SwimGala Timer — Interactive UI Controller
 * Manages Gala Setup, Live Race Capture, Judges Review & Discrepancies,
 * and Standings & Audit Logs.
 */
(function () {
  'use strict';

  const E = window.GalaEngine;
  const S = window.GalaStorage;

  const ui = {
    state: null,
    activeTab: 'capture', // 'setup' | 'capture' | 'judges' | 'standings'
    activeRaceId: null,
    judgesRaceId: null,
    judgesFilter: 'all', // 'all' | 'completed' | 'discrepancies' | 'pending'
    judgesEditingTimes: false,
    showLaneOverrides: false,
    raceForm: {
      title: '',
      distance: '50m',
      customDistance: '',
      stroke: 'Freestyle',
      customStroke: '',
      speedingTicketTime: ''
    },
    editingRaceId: null
  };

  function getActiveGala() {
    let gala = ui.state.galas.find((g) => g.id === ui.state.activeGalaId);
    if (!gala && ui.state.galas.length > 0) {
      gala = ui.state.galas[0];
      ui.state.activeGalaId = gala.id;
    }
    return gala;
  }

  function persist() {
    const gala = getActiveGala();
    if (gala) {
      gala.updatedAt = new Date().toISOString();
    }
    S.saveState(ui.state);
  }

  function escapeHtml(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message, type) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const el = document.createElement('div');
    el.className = 'toast' + (type ? ' ' + type : '');
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3000);
  }

  function ensureValidSelections() {
    const gala = getActiveGala();
    if (!gala) return;
    const races = gala.races || [];
    if (races.length === 0) {
      ui.activeRaceId = null;
      ui.judgesRaceId = null;
      return;
    }
    if (!races.some((r) => r.id === ui.activeRaceId)) {
      ui.activeRaceId = races[0].id;
    }
    if (!races.some((r) => r.id === ui.judgesRaceId)) {
      // Prefer first race with discrepancies or first race with data
      const calc = E.calculateGala(gala);
      const discRace = races.find((r) => calc.raceResults[r.id].discrepancyCount > 0);
      const dataRace = races.find((r) => calc.raceResults[r.id].hasAnyData);
      ui.judgesRaceId = (discRace || dataRace || races[0]).id;
    }
  }

  function renumberRaces(gala) {
    gala.races.forEach((r, idx) => {
      r.number = idx + 1;
    });
  }

  /* =========================================================================
   * Topbar & Global Controls
   * ========================================================================= */
  function renderTopbar(galaCalc) {
    const gala = getActiveGala();
    const metaEl = document.getElementById('topbar-gala-meta');
    if (metaEl && gala) {
      const dateText = gala.date ? formatDateFriendly(gala.date) : 'No date';
      metaEl.textContent = `${gala.name} · ${dateText}`;
    }

    // Gala selector dropdown
    const selector = document.getElementById('gala-selector');
    if (selector) {
      selector.innerHTML = ui.state.galas
        .map(
          (g) =>
            `<option value="${escapeHtml(g.id)}" ${g.id === gala.id ? 'selected' : ''}>${escapeHtml(
              g.name
            )} (${escapeHtml(g.date || 'No date')})</option>`
        )
        .join('');
    }

    // Active tab highlight
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      const active = btn.dataset.tab === ui.activeTab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    // Badges
    const capBadge = document.getElementById('badge-capture');
    if (capBadge && galaCalc) {
      capBadge.textContent = `${galaCalc.summary.completedRaces}/${galaCalc.summary.totalRaces}`;
    }

    const judgesBadge = document.getElementById('badge-judges');
    if (judgesBadge && galaCalc) {
      if (galaCalc.summary.racesWithDiscrepancies > 0) {
        judgesBadge.hidden = false;
        judgesBadge.className = 'tab-pill alert';
        judgesBadge.textContent = `${galaCalc.summary.racesWithDiscrepancies} !`;
        judgesBadge.title = `${galaCalc.summary.racesWithDiscrepancies} race(s) with Judges discrepancies`;
      } else if (galaCalc.summary.judgesVerifiedRaces > 0) {
        judgesBadge.hidden = false;
        judgesBadge.className = 'tab-pill ok';
        judgesBadge.textContent = `${galaCalc.summary.judgesVerifiedRaces} ✓`;
        judgesBadge.title = `${galaCalc.summary.judgesVerifiedRaces} race(s) verified`;
      } else {
        judgesBadge.hidden = true;
      }
    }
  }

  function formatDateFriendly(isoDate) {
    if (!isoDate) return '';
    const parts = isoDate.split('-');
    if (parts.length !== 3) return isoDate;
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    if (isNaN(d.getTime())) return isoDate;
    return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }

  function render() {
    ensureValidSelections();
    const gala = getActiveGala();
    const galaCalc = E.calculateGala(gala);
    renderTopbar(galaCalc);

    const main = document.getElementById('main-content');
    if (!main) return;

    if (ui.activeTab === 'setup') {
      main.innerHTML = renderSetupView(gala, galaCalc);
      bindSetupEvents(gala);
    } else if (ui.activeTab === 'capture') {
      main.innerHTML = renderCaptureView(gala, galaCalc);
      bindCaptureEvents(gala);
    } else if (ui.activeTab === 'judges') {
      main.innerHTML = renderJudgesView(gala, galaCalc);
      bindJudgesEvents(gala);
    } else if (ui.activeTab === 'standings') {
      main.innerHTML = renderStandingsView(gala, galaCalc);
      bindStandingsEvents(gala);
    }
  }

  /* =========================================================================
   * Shared Component: Live Running Team Totals Sidebar
   * ========================================================================= */
  function renderStandingsSidebarHtml(gala, galaCalc) {
    const standings = galaCalc.standings;
    const maxPts = standings.length > 0 ? Math.max(1, standings[0].points) : 1;

    const discrepancyCallout =
      galaCalc.summary.racesWithDiscrepancies > 0
        ? `<div class="alert-banner danger" style="margin:12px 0 0;padding:10px 12px;font-size:12px;">
            <div>
              <strong>${galaCalc.summary.racesWithDiscrepancies} race(s)</strong> have Judges discrepancies.
            </div>
            <button class="btn btn-xs btn-danger" data-action="goto-judges">Review</button>
          </div>`
        : '';

    const rowsHtml =
      standings.length === 0
        ? `<div class="muted small">Add teams in Gala Setup to track live points.</div>`
        : standings
            .map((t) => {
              const pct = Math.round((t.points / maxPts) * 100);
              const rankText = t.isTied ? `=${E.formatOrdinal(t.rank)}` : E.formatOrdinal(t.rank);
              return `
                <div class="standing-row">
                  <div class="standing-top">
                    <div class="standing-left">
                      <span class="standing-rank">${escapeHtml(rankText)}</span>
                      <span class="team-dot" style="background:${escapeHtml(t.color)}"></span>
                      <span class="standing-name" title="${escapeHtml(t.name)}">${escapeHtml(t.name)}</span>
                    </div>
                    <span class="standing-pts">${escapeHtml(E.formatPoints(t.points))}</span>
                  </div>
                  <div class="standing-bar-track">
                    <div class="standing-bar-fill" style="width:${pct}%;background:${escapeHtml(t.color)}"></div>
                  </div>
                  <div class="standing-meta">
                    <span>1st: <strong>${t.firstPlaces}</strong></span>
                    <span>ST: <strong>${t.stCount}</strong></span>
                    <span>DQ: <strong>${t.dqCount}</strong></span>
                    <span>NS: <strong>${t.nsCount}</strong></span>
                  </div>
                </div>
              `;
            })
            .join('');

    return `
      <aside class="card sticky-sidebar" id="live-standings-card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Live Team Totals</h2>
            <div class="card-subtitle">${galaCalc.summary.completedRaces} of ${galaCalc.summary.totalRaces} races complete</div>
          </div>
          <span class="badge badge-info">Auto-updating</span>
        </div>
        <div class="card-body" id="live-standings-body">
          ${rowsHtml}
          ${discrepancyCallout}
        </div>
      </aside>
    `;
  }

  function updateLiveStandingsSidebar(gala) {
    const galaCalc = E.calculateGala(gala);
    renderTopbar(galaCalc);
    const card = document.getElementById('live-standings-card');
    if (card) {
      const temp = document.createElement('div');
      temp.innerHTML = renderStandingsSidebarHtml(gala, galaCalc).trim();
      card.replaceWith(temp.firstElementChild);
      const gotoBtn = document.querySelector('#live-standings-card [data-action="goto-judges"]');
      if (gotoBtn) {
        gotoBtn.addEventListener('click', () => {
          ui.activeTab = 'judges';
          ui.judgesFilter = 'discrepancies';
          render();
        });
      }
    }
    return galaCalc;
  }

  /* =========================================================================
   * VIEW 1: GALA SETUP
   * ========================================================================= */
  function renderSetupView(gala, galaCalc) {
    const teamRows = gala.teams
      .map(
        (t, idx) => `
          <div class="team-edit-row" data-team-id="${escapeHtml(t.id)}">
            <input type="color" class="color-picker-input" value="${escapeHtml(t.color)}" data-team-color="${escapeHtml(t.id)}" title="Team color" />
            <input type="text" class="input" value="${escapeHtml(t.name)}" data-team-name="${escapeHtml(t.id)}" placeholder="Team ${idx + 1} name" maxlength="40" />
            <button class="btn btn-sm btn-danger" data-remove-team="${escapeHtml(t.id)}" ${gala.teams.length <= 1 ? 'disabled' : ''} title="Remove team">✕</button>
          </div>
        `
      )
      .join('');

    const laneOptions = [];
    for (let l = 1; l <= E.MAX_LANES; l++) {
      laneOptions.push(`<option value="${l}" ${Number(gala.laneCount) === l ? 'selected' : ''}>${l} ${l === 1 ? 'Lane' : 'Lanes'}</option>`);
    }

    const laneAssignItems = [];
    for (let l = 1; l <= gala.laneCount; l++) {
      const assignedId = (gala.laneAssignments && gala.laneAssignments[String(l)]) || '';
      const opts = [
        `<option value="">— Empty / Unassigned —</option>`,
        ...gala.teams.map(
          (t) => `<option value="${escapeHtml(t.id)}" ${assignedId === t.id ? 'selected' : ''}>${escapeHtml(t.name)}</option>`
        )
      ].join('');
      laneAssignItems.push(`
        <div class="lane-assign-item">
          <span class="lane-num-badge">${l}</span>
          <select class="select" data-lane-assign="${l}" aria-label="Lane ${l} team assignment">
            ${opts}
          </select>
        </div>
      `);
    }

    const strokeOptions = E.STROKES.map(
      (st) => `<option value="${escapeHtml(st)}" ${ui.raceForm.stroke === st ? 'selected' : ''}>${escapeHtml(st)}</option>`
    ).join('');

    const distanceOptions = E.DISTANCES.map(
      (d) => `<option value="${escapeHtml(d)}" ${ui.raceForm.distance === d ? 'selected' : ''}>${escapeHtml(d)}</option>`
    ).join('');

    const raceRowsHtml =
      gala.races.length === 0
        ? `<tr><td colspan="6" class="empty-state">No races added yet. Add up to 60 races above to start capturing times.</td></tr>`
        : gala.races
            .map((r, idx) => {
              const rc = galaCalc.raceResults[r.id];
              let statusBadge = '<span class="badge badge-ns">Not started</span>';
              if (rc.discrepancyCount > 0) {
                statusBadge = `<span class="badge badge-discrepancy">${rc.discrepancyCount} Discrepancy</span>`;
              } else if (rc.isComplete) {
                statusBadge = `<span class="badge badge-ok">Complete (${rc.entryCount} lanes)</span>`;
              } else if (rc.hasAnyData) {
                statusBadge = `<span class="badge badge-info">In Progress</span>`;
              }
              return `
                <tr>
                  <td class="mono"><strong>#${r.number}</strong></td>
                  <td>
                    <strong>${escapeHtml(r.distance)} ${escapeHtml(r.stroke)}</strong>
                    ${r.title ? `<div class="small muted">${escapeHtml(r.title)}</div>` : ''}
                  </td>
                  <td class="mono">${r.speedingTicketTime ? `<span class="badge badge-st">${escapeHtml(r.speedingTicketTime)}</span>` : '<span class="muted">None</span>'}</td>
                  <td>${statusBadge}</td>
                  <td class="text-right" style="white-space:nowrap;">
                    <button class="btn btn-xs" data-race-capture="${escapeHtml(r.id)}">Enter Times</button>
                    <button class="btn btn-xs" data-race-edit="${escapeHtml(r.id)}" title="Edit race details">Edit</button>
                    <button class="btn btn-xs" data-race-dup="${escapeHtml(r.id)}" ${gala.races.length >= E.MAX_RACES ? 'disabled' : ''} title="Duplicate race">Copy</button>
                    <button class="btn btn-xs" data-race-up="${escapeHtml(r.id)}" ${idx === 0 ? 'disabled' : ''} title="Move up">↑</button>
                    <button class="btn btn-xs" data-race-down="${escapeHtml(r.id)}" ${idx === gala.races.length - 1 ? 'disabled' : ''} title="Move down">↓</button>
                    <button class="btn btn-xs btn-danger" data-race-delete="${escapeHtml(r.id)}" title="Delete race">✕</button>
                  </td>
                </tr>
              `;
            })
            .join('');

    const editingRace = ui.editingRaceId ? gala.races.find((r) => r.id === ui.editingRaceId) : null;

    return `
      <div class="setup-grid">
        <!-- Gala Details & Scoring Settings -->
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Gala Details &amp; Rules</h2>
              <div class="card-subtitle">Configure name, date, active lanes (up to 8), and scoring options.</div>
            </div>
          </div>
          <div class="card-body">
            <div class="form-row">
              <div class="field">
                <label for="setup-gala-name">Gala Name</label>
                <input id="setup-gala-name" class="input" type="text" value="${escapeHtml(gala.name)}" placeholder="e.g. Summer Junior Gala" />
              </div>
              <div class="field">
                <label for="setup-gala-date">Gala Date</label>
                <input id="setup-gala-date" class="input" type="date" value="${escapeHtml(gala.date)}" />
              </div>
              <div class="field">
                <label for="setup-lane-count">Number of Lanes (max 8)</label>
                <select id="setup-lane-count" class="select">${laneOptions.join('')}</select>
              </div>
            </div>

            <div class="form-row" style="margin-bottom:0;">
              <div class="field">
                <label for="setup-scoring-mode">DQ / Speeding Ticket Ranking Rule</label>
                <select id="setup-scoring-mode" class="select">
                  <option value="move_up" ${(gala.settings && gala.settings.scoringMode) !== 'forfeit_slot' ? 'selected' : ''}>Standard: Eligible swimmers move up (1st gets total lanes pts)</option>
                  <option value="forfeit_slot" ${(gala.settings && gala.settings.scoringMode) === 'forfeit_slot' ? 'selected' : ''}>Forfeit slot: DQ/ST forfeit their finishing slot points</option>
                </select>
                <span class="field-hint">Lane totals include ST, DQ, and NS (e.g. 8 lanes → 1st gets 8 pts regardless of ST/DQ/NS).</span>
              </div>
              <div class="field">
                <label for="setup-tie-mode">Dead Heat (Tie) Points</label>
                <select id="setup-tie-mode" class="select">
                  <option value="split" ${(gala.settings && gala.settings.tieMode) !== 'equal' ? 'selected' : ''}>Split tied place points (e.g. 5.5 each)</option>
                  <option value="equal" ${(gala.settings && gala.settings.tieMode) === 'equal' ? 'selected' : ''}>Award full place points to each tied lane</option>
                </select>
              </div>
            </div>
          </div>
        </section>

        <!-- Competing Teams -->
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Competing Teams (${gala.teams.length} / ${E.MAX_TEAMS})</h2>
              <div class="card-subtitle">Up to 8 teams. Assign each team to one or more lanes below.</div>
            </div>
            <button id="btn-add-team" class="btn btn-primary btn-sm" ${gala.teams.length >= E.MAX_TEAMS ? 'disabled' : ''}>+ Add Team</button>
          </div>
          <div class="card-body">
            ${teamRows}
          </div>
        </section>
      </div>

      <!-- Lane Assignments -->
      <section class="card section-spacer">
        <div class="card-header">
          <div>
            <h2 class="card-title">Lane Assignments (${gala.laneCount} Lanes)</h2>
            <div class="card-subtitle">Choose which team is assigned to each lane. A team can be assigned to multiple lanes if needed, and lanes can also be overridden per race.</div>
          </div>
          <button id="btn-auto-assign-lanes" class="btn btn-sm">Auto-Assign Teams 1..${gala.laneCount}</button>
        </div>
        <div class="card-body">
          <div class="lane-assign-grid">
            ${laneAssignItems.join('')}
          </div>
        </div>
      </section>

      <!-- Race Programme (Up to 60 Races) -->
      <section class="card section-spacer">
        <div class="card-header">
          <div>
            <h2 class="card-title">Race Programme (${gala.races.length} / ${E.MAX_RACES} Races)</h2>
            <div class="card-subtitle">Define stroke, distance, and Speeding Ticket time (MM:SS.ms) for each race.</div>
          </div>
          ${gala.races.length > 0 ? `<button id="btn-start-capturing" class="btn btn-primary btn-sm">Go to Race Capture →</button>` : ''}
        </div>
        <div class="card-body">
          <form id="race-builder-form" class="inline-edit-panel" style="border-color:var(--border-strong);background:var(--surface-subtle);">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
              <strong>${editingRace ? `Editing Race #${editingRace.number}` : `Add New Race (#${gala.races.length + 1})`}</strong>
              ${editingRace ? `<button type="button" id="btn-cancel-edit-race" class="btn btn-xs">Cancel Edit</button>` : ''}
            </div>
            <div class="form-row" style="margin-bottom:8px;">
              <div class="field">
                <label for="rf-title">Event / Age Group (Optional)</label>
                <input id="rf-title" class="input" type="text" value="${escapeHtml(ui.raceForm.title)}" placeholder="e.g. Girls U11" />
              </div>
              <div class="field">
                <label for="rf-distance">Distance</label>
                <select id="rf-distance" class="select">
                  ${distanceOptions}
                  <option value="__custom__" ${ui.raceForm.distance === '__custom__' ? 'selected' : ''}>Custom...</option>
                </select>
                ${
                  ui.raceForm.distance === '__custom__'
                    ? `<input id="rf-custom-distance" class="input" type="text" value="${escapeHtml(ui.raceForm.customDistance)}" placeholder="e.g. 75m" style="margin-top:6px;" />`
                    : ''
                }
              </div>
              <div class="field">
                <label for="rf-stroke">Stroke</label>
                <select id="rf-stroke" class="select">
                  ${strokeOptions}
                  <option value="__custom__" ${ui.raceForm.stroke === '__custom__' ? 'selected' : ''}>Custom...</option>
                </select>
                ${
                  ui.raceForm.stroke === '__custom__'
                    ? `<input id="rf-custom-stroke" class="input" type="text" value="${escapeHtml(ui.raceForm.customStroke)}" placeholder="e.g. Kickboard" style="margin-top:6px;" />`
                    : ''
                }
              </div>
              <div class="field">
                <label for="rf-st">Speeding Ticket (MM:SS.ms)</label>
                <input id="rf-st" class="input mono" type="text" value="${escapeHtml(ui.raceForm.speedingTicketTime)}" placeholder="00:34.00" />
                <span class="field-hint">Faster times get ST (0 pts)</span>
              </div>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
              <span id="rf-error" class="field-error"></span>
              <button type="submit" class="btn btn-primary btn-sm" ${!editingRace && gala.races.length >= E.MAX_RACES ? 'disabled' : ''}>
                ${editingRace ? 'Save Race Changes' : '+ Add Race to Programme'}
              </button>
            </div>
          </form>

          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th style="width:60px;">Race</th>
                  <th>Event / Distance &amp; Stroke</th>
                  <th>Speeding Ticket</th>
                  <th>Status</th>
                  <th class="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                ${raceRowsHtml}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    `;
  }

  function bindSetupEvents(gala) {
    const nameInput = document.getElementById('setup-gala-name');
    if (nameInput) {
      nameInput.addEventListener('input', (e) => {
        gala.name = e.target.value;
        persist();
        renderTopbar(E.calculateGala(gala));
      });
    }

    const dateInput = document.getElementById('setup-gala-date');
    if (dateInput) {
      dateInput.addEventListener('change', (e) => {
        gala.date = e.target.value;
        persist();
        renderTopbar(E.calculateGala(gala));
      });
    }

    const laneCountSel = document.getElementById('setup-lane-count');
    if (laneCountSel) {
      laneCountSel.addEventListener('change', (e) => {
        gala.laneCount = Math.min(E.MAX_LANES, Math.max(1, Number(e.target.value) || 6));
        persist();
        render();
      });
    }

    const scoringModeSel = document.getElementById('setup-scoring-mode');
    if (scoringModeSel) {
      scoringModeSel.addEventListener('change', (e) => {
        gala.settings = gala.settings || {};
        gala.settings.scoringMode = e.target.value;
        persist();
        showToast('Scoring rule updated — all races recalculated', 'success');
        render();
      });
    }

    const tieModeSel = document.getElementById('setup-tie-mode');
    if (tieModeSel) {
      tieModeSel.addEventListener('change', (e) => {
        gala.settings = gala.settings || {};
        gala.settings.tieMode = e.target.value;
        persist();
        showToast('Tie rule updated — all races recalculated', 'success');
        render();
      });
    }

    // Team edits
    document.querySelectorAll('[data-team-name]').forEach((input) => {
      input.addEventListener('input', (e) => {
        const team = gala.teams.find((t) => t.id === e.target.dataset.teamName);
        if (team) {
          team.name = e.target.value;
          persist();
          // Update lane assignment dropdown labels live without re-rendering team input
          document.querySelectorAll(`[data-lane-assign] option[value="${team.id}"]`).forEach((opt) => {
            opt.textContent = team.name || 'Unnamed Team';
          });
        }
      });
    });

    document.querySelectorAll('[data-team-color]').forEach((input) => {
      input.addEventListener('input', (e) => {
        const team = gala.teams.find((t) => t.id === e.target.dataset.teamColor);
        if (team) {
          team.color = e.target.value;
          persist();
        }
      });
    });

    document.querySelectorAll('[data-remove-team]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (gala.teams.length <= 1) return;
        const tid = btn.dataset.removeTeam;
        gala.teams = gala.teams.filter((t) => t.id !== tid);
        // Clear any lane assignments pointing to removed team
        Object.keys(gala.laneAssignments || {}).forEach((k) => {
          if (gala.laneAssignments[k] === tid) gala.laneAssignments[k] = '';
        });
        gala.races.forEach((r) => {
          if (r.laneAssignments) {
            Object.keys(r.laneAssignments).forEach((k) => {
              if (r.laneAssignments[k] === tid) r.laneAssignments[k] = '';
            });
          }
        });
        persist();
        render();
      });
    });

    const addTeamBtn = document.getElementById('btn-add-team');
    if (addTeamBtn) {
      addTeamBtn.addEventListener('click', () => {
        if (gala.teams.length >= E.MAX_TEAMS) return;
        const nextIdx = gala.teams.length;
        const newTeam = {
          id: S.uid('team'),
          name: `Team ${nextIdx + 1}`,
          color: E.TEAM_COLORS[nextIdx % E.TEAM_COLORS.length]
        };
        gala.teams.push(newTeam);
        // Auto-place into first empty lane if available
        for (let l = 1; l <= gala.laneCount; l++) {
          if (!gala.laneAssignments[String(l)]) {
            gala.laneAssignments[String(l)] = newTeam.id;
            break;
          }
        }
        persist();
        render();
      });
    }

    // Lane assignments
    document.querySelectorAll('[data-lane-assign]').forEach((sel) => {
      sel.addEventListener('change', (e) => {
        const lane = e.target.dataset.laneAssign;
        gala.laneAssignments = gala.laneAssignments || {};
        gala.laneAssignments[lane] = e.target.value;
        persist();
      });
    });

    const autoAssignBtn = document.getElementById('btn-auto-assign-lanes');
    if (autoAssignBtn) {
      autoAssignBtn.addEventListener('click', () => {
        gala.laneAssignments = {};
        for (let l = 1; l <= gala.laneCount; l++) {
          gala.laneAssignments[String(l)] = gala.teams[l - 1] ? gala.teams[l - 1].id : '';
        }
        persist();
        showToast('Lanes assigned to teams in order', 'success');
        render();
      });
    }

    // Race form dynamic custom toggles
    const rfTitle = document.getElementById('rf-title');
    const rfDist = document.getElementById('rf-distance');
    const rfCustomDist = document.getElementById('rf-custom-distance');
    const rfStroke = document.getElementById('rf-stroke');
    const rfCustomStroke = document.getElementById('rf-custom-stroke');
    const rfSt = document.getElementById('rf-st');

    if (rfTitle) rfTitle.addEventListener('input', (e) => (ui.raceForm.title = e.target.value));
    if (rfDist) {
      rfDist.addEventListener('change', (e) => {
        ui.raceForm.distance = e.target.value;
        render();
      });
    }
    if (rfCustomDist) rfCustomDist.addEventListener('input', (e) => (ui.raceForm.customDistance = e.target.value));
    if (rfStroke) {
      rfStroke.addEventListener('change', (e) => {
        ui.raceForm.stroke = e.target.value;
        render();
      });
    }
    if (rfCustomStroke) rfCustomStroke.addEventListener('input', (e) => (ui.raceForm.customStroke = e.target.value));
    if (rfSt) {
      rfSt.addEventListener('input', (e) => (ui.raceForm.speedingTicketTime = e.target.value));
      rfSt.addEventListener('blur', (e) => {
        const parsed = E.parseTime(e.target.value);
        if (parsed.valid && parsed.normalized) {
          ui.raceForm.speedingTicketTime = parsed.normalized;
          e.target.value = parsed.normalized;
        }
      });
    }

    const cancelEditBtn = document.getElementById('btn-cancel-edit-race');
    if (cancelEditBtn) {
      cancelEditBtn.addEventListener('click', () => {
        ui.editingRaceId = null;
        ui.raceForm = { title: '', distance: '50m', customDistance: '', stroke: 'Freestyle', customStroke: '', speedingTicketTime: '' };
        render();
      });
    }

    const raceForm = document.getElementById('race-builder-form');
    if (raceForm) {
      raceForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const errEl = document.getElementById('rf-error');
        const distVal = ui.raceForm.distance === '__custom__' ? ui.raceForm.customDistance.trim() : ui.raceForm.distance;
        const strokeVal = ui.raceForm.stroke === '__custom__' ? ui.raceForm.customStroke.trim() : ui.raceForm.stroke;
        const stRaw = ui.raceForm.speedingTicketTime.trim();

        if (!distVal) {
          if (errEl) errEl.textContent = 'Please enter a race distance.';
          return;
        }
        if (!strokeVal) {
          if (errEl) errEl.textContent = 'Please enter a stroke.';
          return;
        }
        const stParsed = E.parseTime(stRaw);
        if (!stParsed.valid) {
          if (errEl) errEl.textContent = 'Speeding Ticket: ' + stParsed.error;
          return;
        }

        if (ui.editingRaceId) {
          const race = gala.races.find((r) => r.id === ui.editingRaceId);
          if (race) {
            race.title = ui.raceForm.title.trim();
            race.distance = distVal;
            race.stroke = strokeVal;
            race.speedingTicketTime = stParsed.normalized;
          }
          ui.editingRaceId = null;
          showToast('Race updated — ST & points recalculated', 'success');
        } else {
          if (gala.races.length >= E.MAX_RACES) {
            showToast(`Maximum of ${E.MAX_RACES} races reached`, 'error');
            return;
          }
          const newRace = S.createRace(gala.races.length + 1, {
            title: ui.raceForm.title.trim(),
            distance: distVal,
            stroke: strokeVal,
            speedingTicketTime: stParsed.normalized
          });
          gala.races.push(newRace);
          ui.activeRaceId = newRace.id;
          showToast(`Added Race #${newRace.number}: ${distVal} ${strokeVal}`, 'success');
        }

        ui.raceForm.title = '';
        persist();
        render();
      });
    }

    // Race table row actions
    document.querySelectorAll('[data-race-capture]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.activeRaceId = btn.dataset.raceCapture;
        ui.activeTab = 'capture';
        render();
      });
    });

    document.querySelectorAll('[data-race-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const r = gala.races.find((x) => x.id === btn.dataset.raceEdit);
        if (!r) return;
        ui.editingRaceId = r.id;
        ui.raceForm = {
          title: r.title || '',
          distance: E.DISTANCES.includes(r.distance) ? r.distance : '__custom__',
          customDistance: E.DISTANCES.includes(r.distance) ? '' : r.distance || '',
          stroke: E.STROKES.includes(r.stroke) ? r.stroke : '__custom__',
          customStroke: E.STROKES.includes(r.stroke) ? '' : r.stroke || '',
          speedingTicketTime: r.speedingTicketTime || ''
        };
        render();
        const formEl = document.getElementById('race-builder-form');
        if (formEl) formEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    });

    document.querySelectorAll('[data-race-dup]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (gala.races.length >= E.MAX_RACES) return;
        const orig = gala.races.find((x) => x.id === btn.dataset.raceDup);
        if (!orig) return;
        const copy = S.createRace(gala.races.length + 1, {
          title: orig.title,
          distance: orig.distance,
          stroke: orig.stroke,
          speedingTicketTime: orig.speedingTicketTime
        });
        gala.races.push(copy);
        persist();
        showToast(`Duplicated as Race #${copy.number}`, 'success');
        render();
      });
    });

    document.querySelectorAll('[data-race-up]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = gala.races.findIndex((x) => x.id === btn.dataset.raceUp);
        if (idx > 0) {
          const tmp = gala.races[idx - 1];
          gala.races[idx - 1] = gala.races[idx];
          gala.races[idx] = tmp;
          renumberRaces(gala);
          persist();
          render();
        }
      });
    });

    document.querySelectorAll('[data-race-down]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = gala.races.findIndex((x) => x.id === btn.dataset.raceDown);
        if (idx >= 0 && idx < gala.races.length - 1) {
          const tmp = gala.races[idx + 1];
          gala.races[idx + 1] = gala.races[idx];
          gala.races[idx] = tmp;
          renumberRaces(gala);
          persist();
          render();
        }
      });
    });

    document.querySelectorAll('[data-race-delete]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const r = gala.races.find((x) => x.id === btn.dataset.raceDelete);
        if (!r) return;
        if (!confirm(`Delete Race #${r.number} (${r.distance} ${r.stroke}) and all its recorded times?`)) return;
        gala.races = gala.races.filter((x) => x.id !== r.id);
        renumberRaces(gala);
        if (ui.editingRaceId === r.id) ui.editingRaceId = null;
        persist();
        showToast('Race deleted', 'success');
        render();
      });
    });

    const startCapBtn = document.getElementById('btn-start-capturing');
    if (startCapBtn) {
      startCapBtn.addEventListener('click', () => {
        ui.activeTab = 'capture';
        render();
      });
    }
  }

  /* =========================================================================
   * VIEW 2: RACE CAPTURE (Main Time Entry + Live Sidebar)
   * ========================================================================= */
  function renderLaneStatusBadges(lane) {
    const badges = [];
    if (lane.isNS) {
      badges.push(`<span class="badge badge-ns">NS · Non Starter</span>`);
    } else {
      if (lane.isDQ) {
        badges.push(`<span class="badge badge-dq">DQ · 0 pts</span>`);
      }
      if (lane.isST) {
        badges.push(
          `<span class="badge badge-st" title="Faster than Speeding Ticket by ${escapeHtml(E.formatDeltaMs(lane.stDiffMs))}">ST (${escapeHtml(
            E.formatDeltaMs(lane.stDiffMs)
          )})</span>`
        );
      }
      if (!lane.isDQ && !lane.isST) {
        if (!lane.timeValid) {
          badges.push(`<span class="badge badge-dq">Invalid format</span>`);
        } else if (lane.timeMs !== null) {
          badges.push(`<span class="badge badge-ok">Valid</span>`);
        } else {
          badges.push(`<span class="muted small">Awaiting time</span>`);
        }
      }
    }
    return badges.join(' ');
  }

  function renderPlaceBadge(place, isTied) {
    if (!place) return `<span class="muted">—</span>`;
    const cls = place === 1 ? 'p1' : place === 2 ? 'p2' : place === 3 ? 'p3' : '';
    const txt = (isTied ? '=' : '') + E.formatOrdinal(place);
    return `<span class="place-badge ${cls}">${escapeHtml(txt)}</span>`;
  }

  function renderCaptureRows(gala, race, raceCalc, idPrefix) {
    const prefix = idPrefix || 'cap';
    return raceCalc.lanes
      .map((lane) => {
        const rowClass = lane.isNS
          ? 'row-ns'
          : lane.isDQ
          ? 'row-dq'
          : lane.isST
          ? 'row-st'
          : '';

        const teamCell = ui.showLaneOverrides
          ? `<select class="select" style="min-width:140px;padding:5px 8px;" data-race-lane-team="${lane.lane}">
              <option value="">— Empty —</option>
              ${gala.teams
                .map(
                  (t) =>
                    `<option value="${escapeHtml(t.id)}" ${lane.teamId === t.id ? 'selected' : ''}>${escapeHtml(t.name)}</option>`
                )
                .join('')}
            </select>`
          : lane.isAssigned
          ? `<span class="team-pill"><span class="team-dot" style="background:${escapeHtml(lane.teamColor)}"></span>${escapeHtml(lane.teamName)}</span>`
          : `<span class="muted small">Empty lane</span>`;

        const disabledLane = !lane.isParticipating;
        const dqRowHtml = lane.isDQ
          ? `
            <tr class="dq-reason-row" data-dq-row="${prefix}-${lane.lane}">
              <td colspan="7">
                <div class="dq-reason-box">
                  <div class="dq-reason-header">
                    <label for="${prefix}-dq-reason-${lane.lane}">Lane ${lane.lane} DQ Reason:</label>
                    <input id="${prefix}-dq-reason-${lane.lane}" class="input" type="text" data-dq-reason="${lane.lane}" value="${escapeHtml(
                      lane.dqReason
                    )}" placeholder="Explain why this lane was disqualified (e.g. False start, One-hand touch)..." />
                  </div>
                  <div class="dq-quick-chips">
                    ${E.DQ_QUICK_REASONS.map(
                      (reason) =>
                        `<button type="button" class="chip-btn" data-dq-chip="${lane.lane}" data-reason="${escapeHtml(reason)}">${escapeHtml(
                          reason
                        )}</button>`
                    ).join('')}
                  </div>
                </div>
              </td>
            </tr>
          `
          : '';

        return `
          <tr class="${rowClass}" data-lane-row="${prefix}-${lane.lane}">
            <td><span class="lane-num-badge">${lane.lane}</span></td>
            <td>${teamCell}</td>
            <td>
              <input
                type="text"
                class="input time-input ${!lane.timeValid ? 'invalid' : ''}"
                data-time-input="${lane.lane}"
                value="${lane.isNS ? 'NS' : escapeHtml(lane.timeStr)}"
                placeholder="MM:SS.ms"
                ${lane.isNS || disabledLane ? 'disabled' : ''}
                autocomplete="off"
                spellcheck="false"
                aria-label="Lane ${lane.lane} time in MM:SS.ms"
              />
              <div class="field-error" data-time-err="${prefix}-${lane.lane}">${
                !lane.timeValid && lane.timeError ? escapeHtml(lane.timeError) : ''
              }</div>
            </td>
            <td>
              <div class="flag-group">
                <button type="button" class="flag-btn ${lane.isNS ? 'ns-active' : ''}" data-toggle-ns="${lane.lane}" ${
                  disabledLane ? 'disabled' : ''
                } title="Mark as Non Starter (0 points; still counted in lane total)">NS</button>
                <button type="button" class="flag-btn ${lane.isDQ ? 'dq-active' : ''}" data-toggle-dq="${lane.lane}" ${
                  lane.isNS || disabledLane ? 'disabled' : ''
                } title="Flag as Disqualified (0 points, enter reason)">DQ</button>
              </div>
            </td>
            <td data-status-cell="${prefix}-${lane.lane}">${renderLaneStatusBadges(lane)}</td>
            <td class="text-center" data-place-cell="${prefix}-${lane.lane}">${renderPlaceBadge(lane.place, lane.isTied)}</td>
            <td class="text-right" data-points-cell="${prefix}-${lane.lane}">
              <span class="points-val ${lane.points === 0 ? 'zero' : ''}">${escapeHtml(E.formatPoints(lane.points))}</span>
            </td>
          </tr>
          ${dqRowHtml}
        `;
      })
      .join('');
  }

  function renderCaptureView(gala, galaCalc) {
    if (gala.races.length === 0) {
      return `
        <div class="workspace-grid">
          <div class="card">
            <div class="empty-state">
              <h3>No Races Configured Yet</h3>
              <p>Set up your teams, lane assignments, and races in Gala Setup to begin capturing times.</p>
              <button class="btn btn-primary" id="btn-empty-goto-setup">Open Gala Setup</button>
            </div>
          </div>
          ${renderStandingsSidebarHtml(gala, galaCalc)}
        </div>
      `;
    }

    const raceIdx = Math.max(
      0,
      gala.races.findIndex((r) => r.id === ui.activeRaceId)
    );
    const race = gala.races[raceIdx];
    const rc = galaCalc.raceResults[race.id];

    const jumpOptions = gala.races
      .map((r) => {
        const rCalc = galaCalc.raceResults[r.id];
        const mark = rCalc.discrepancyCount > 0 ? ' [!]' : rCalc.isComplete ? ' [✓]' : '';
        return `<option value="${escapeHtml(r.id)}" ${r.id === race.id ? 'selected' : ''}>Race #${r.number}: ${escapeHtml(
          E.formatRaceLabel(r)
        )}${mark}</option>`;
      })
      .join('');

    return `
      <div class="workspace-grid">
        <div>
          <!-- Race Switcher -->
          <div class="race-nav-bar">
            <div class="race-nav-controls">
              <button class="btn btn-sm" id="btn-prev-race" ${raceIdx === 0 ? 'disabled' : ''}>← Prev</button>
              <select id="race-jump-select" class="select race-jump-select" aria-label="Select Race">
                ${jumpOptions}
              </select>
              <button class="btn btn-sm" id="btn-next-race" ${raceIdx >= gala.races.length - 1 ? 'disabled' : ''}>Next →</button>
            </div>
            <div style="display:flex;gap:8px;align-items:center;">
              <button class="btn btn-sm" id="btn-open-race-judges">Judges Order ${
                rc.discrepancyCount > 0
                  ? `<span class="badge badge-discrepancy">${rc.discrepancyCount}!</span>`
                  : rc.hasJudgesOrder
                  ? `<span class="badge badge-ok">✓</span>`
                  : ''
              }</button>
            </div>
          </div>

          <!-- Active Race Capture Card -->
          <section class="card">
            <div class="card-header">
              <div>
                <h1 class="card-title">Race #${race.number}: ${escapeHtml(E.formatRaceLabel(race))}</h1>
                <div class="card-subtitle">Enter times as <strong>MM:SS.ms</strong> (e.g. <span class="mono">00:34.25</span>), digits only (e.g. <span class="mono">23546</span> → <span class="mono">02:35.46</span>), or <span class="mono">NS</span>. Press Enter for next lane.</div>
              </div>
              <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                <button class="btn btn-xs" id="btn-toggle-lane-overrides">${ui.showLaneOverrides ? 'Done Editing Lanes' : 'Override Lane Teams'}</button>
                <button class="btn btn-xs btn-danger" id="btn-clear-race-times">Clear Race</button>
              </div>
            </div>

            <!-- Race Meta & Inline ST Editor -->
            <div class="race-meta-strip">
              <span class="meta-chip">Distance: <strong>${escapeHtml(race.distance)}</strong></span>
              <span class="meta-chip">Stroke: <strong>${escapeHtml(race.stroke)}</strong></span>
              <span class="meta-chip st-chip">
                Speeding Ticket:
                <input id="capture-st-input" class="input mono" style="width:105px;padding:3px 7px;font-size:13px;font-weight:700;" value="${escapeHtml(
                  race.speedingTicketTime || ''
                )}" placeholder="None" title="Edit Speeding Ticket time (MM:SS.ms)" />
              </span>
              <span class="meta-chip" id="capture-entries-chip">
                Lanes: <strong>${rc.entryCount}</strong>
                ${rc.nsCount > 0 ? `<span class="muted">(incl. ${rc.nsCount} NS)</span>` : ''}
              </span>
              <span class="meta-chip" id="capture-flags-chip">
                ST: <strong>${rc.stCount}</strong> · DQ: <strong>${rc.dqCount}</strong>
              </span>
            </div>

            ${
              rc.discrepancyCount > 0
                ? `<div class="alert-banner danger" style="margin:12px 18px 0;">
                    <div>
                      <strong>Judges Discrepancy Flagged:</strong> ${rc.discrepancyCount} lane(s) differ between recorded times and Judges finishing order.
                    </div>
                    <button class="btn btn-xs btn-danger" id="btn-banner-judges">Compare in Judges Review</button>
                  </div>`
                : ''
            }

            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th style="width:58px;">Lane</th>
                    <th>Team</th>
                    <th style="width:155px;">Time (MM:SS.ms)</th>
                    <th style="width:110px;">Flags</th>
                    <th>Status / ST</th>
                    <th class="text-center" style="width:86px;">Order</th>
                    <th class="text-right" style="width:76px;">Points</th>
                  </tr>
                </thead>
                <tbody id="capture-tbody">
                  ${renderCaptureRows(gala, race, rc, 'cap')}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        ${renderStandingsSidebarHtml(gala, galaCalc)}
      </div>
    `;
  }

  function updateRaceRowVisuals(gala, race, prefix) {
    const rc = E.calculateRace(gala, race);

    // Update meta chips if present
    const entriesChip = document.getElementById('capture-entries-chip');
    if (entriesChip) {
      entriesChip.innerHTML = `Lanes: <strong>${rc.entryCount}</strong> ${
        rc.nsCount > 0 ? `<span class="muted">(incl. ${rc.nsCount} NS)</span>` : ''
      }`;
    }
    const flagsChip = document.getElementById('capture-flags-chip');
    if (flagsChip) {
      flagsChip.innerHTML = `ST: <strong>${rc.stCount}</strong> · DQ: <strong>${rc.dqCount}</strong>`;
    }

    // Update each lane's live cells without disturbing focused input
    for (const lane of rc.lanes) {
      const row = document.querySelector(`[data-lane-row="${prefix}-${lane.lane}"]`);
      if (row) {
        row.className = lane.isNS ? 'row-ns' : lane.isDQ ? 'row-dq' : lane.isST ? 'row-st' : '';
      }
      const errEl = document.querySelector(`[data-time-err="${prefix}-${lane.lane}"]`);
      if (errEl) {
        errEl.textContent = !lane.timeValid && lane.timeError ? lane.timeError : '';
      }
      const timeInput = row ? row.querySelector(`[data-time-input="${lane.lane}"]`) : null;
      if (timeInput) {
        timeInput.classList.toggle('invalid', !lane.timeValid);
      }
      const statusCell = document.querySelector(`[data-status-cell="${prefix}-${lane.lane}"]`);
      if (statusCell) {
        statusCell.innerHTML = renderLaneStatusBadges(lane);
      }
      const placeCell = document.querySelector(`[data-place-cell="${prefix}-${lane.lane}"]`);
      if (placeCell) {
        placeCell.innerHTML = renderPlaceBadge(lane.place, lane.isTied);
      }
      const pointsCell = document.querySelector(`[data-points-cell="${prefix}-${lane.lane}"]`);
      if (pointsCell) {
        pointsCell.innerHTML = `<span class="points-val ${lane.points === 0 ? 'zero' : ''}">${escapeHtml(
          E.formatPoints(lane.points)
        )}</span>`;
      }
    }

    updateLiveStandingsSidebar(gala);
    return rc;
  }

  function ensureEntry(race, laneNum) {
    race.entries = race.entries || {};
    const key = String(laneNum);
    if (!race.entries[key]) {
      race.entries[key] = { timeStr: '', isNS: false, isDQ: false, dqReason: '' };
    }
    return race.entries[key];
  }

  function bindRaceTimeEditorHandlers(container, gala, race, prefix, onAfterLiveUpdate) {
    if (!container) return;

    // Time inputs
    const timeInputs = Array.from(container.querySelectorAll('[data-time-input]'));
    timeInputs.forEach((input, idx) => {
      input.addEventListener('input', (e) => {
        const laneNum = Number(e.target.dataset.timeInput);
        const val = e.target.value;
        const entry = ensureEntry(race, laneNum);

        // Quick shortcut: typing NS sets Non Starter
        if (val.trim().toUpperCase() === 'NS') {
          entry.isNS = true;
          entry.isDQ = false;
          entry.dqReason = '';
          entry.timeStr = '';
          if (race.judgesOrder) delete race.judgesOrder[String(laneNum)];
          persist();
          render();
          return;
        }

        entry.timeStr = val;
        persist();
        updateRaceRowVisuals(gala, race, prefix);
        if (onAfterLiveUpdate) onAfterLiveUpdate();
      });

      input.addEventListener('blur', (e) => {
        const laneNum = Number(e.target.dataset.timeInput);
        const entry = ensureEntry(race, laneNum);
        const parsed = E.parseTime(entry.timeStr);
        if (parsed.valid && parsed.normalized && parsed.normalized !== entry.timeStr) {
          entry.timeStr = parsed.normalized;
          e.target.value = parsed.normalized;
          persist();
          updateRaceRowVisuals(gala, race, prefix);
          if (onAfterLiveUpdate) onAfterLiveUpdate();
        }
      });

      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const laneNum = Number(e.target.dataset.timeInput);
          const entry = ensureEntry(race, laneNum);
          const parsed = E.parseTime(entry.timeStr);
          if (parsed.valid && parsed.normalized && parsed.normalized !== entry.timeStr) {
            entry.timeStr = parsed.normalized;
            e.target.value = parsed.normalized;
            persist();
            updateRaceRowVisuals(gala, race, prefix);
            if (onAfterLiveUpdate) onAfterLiveUpdate();
          }
          const next = timeInputs.slice(idx + 1).find((el) => !el.disabled);
          if (next) {
            next.focus();
            next.select();
          } else {
            e.target.blur();
          }
        }
      });
    });

    // NS toggle
    container.querySelectorAll('[data-toggle-ns]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const laneNum = Number(btn.dataset.toggleNs);
        const entry = ensureEntry(race, laneNum);
        entry.isNS = !entry.isNS;
        if (entry.isNS) {
          entry.timeStr = '';
          entry.isDQ = false;
          entry.dqReason = '';
          if (race.judgesOrder) delete race.judgesOrder[String(laneNum)];
        }
        persist();
        render();
      });
    });

    // DQ toggle
    container.querySelectorAll('[data-toggle-dq]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const laneNum = Number(btn.dataset.toggleDq);
        const entry = ensureEntry(race, laneNum);
        if (entry.isNS) return;
        entry.isDQ = !entry.isDQ;
        if (!entry.isDQ) {
          entry.dqReason = '';
        }
        persist();
        render();
        if (entry.isDQ) {
          const reasonInput = document.getElementById(`${prefix}-dq-reason-${laneNum}`);
          if (reasonInput) reasonInput.focus();
        }
      });
    });

    // DQ reason text
    container.querySelectorAll('[data-dq-reason]').forEach((input) => {
      input.addEventListener('input', (e) => {
        const laneNum = Number(e.target.dataset.dqReason);
        const entry = ensureEntry(race, laneNum);
        entry.dqReason = e.target.value;
        persist();
      });
    });

    // DQ quick reason chips
    container.querySelectorAll('[data-dq-chip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const laneNum = Number(btn.dataset.dqChip);
        const reason = btn.dataset.reason;
        const entry = ensureEntry(race, laneNum);
        entry.dqReason = reason;
        persist();
        const reasonInput = document.getElementById(`${prefix}-dq-reason-${laneNum}`);
        if (reasonInput) reasonInput.value = reason;
      });
    });

    // Per-race lane team override dropdowns
    container.querySelectorAll('[data-race-lane-team]').forEach((sel) => {
      sel.addEventListener('change', (e) => {
        const lane = e.target.dataset.raceLaneTeam;
        if (!race.laneAssignments) {
          race.laneAssignments = Object.assign({}, gala.laneAssignments || {});
        }
        race.laneAssignments[lane] = e.target.value;
        persist();
        render();
      });
    });
  }

  function bindCaptureEvents(gala) {
    const emptyBtn = document.getElementById('btn-empty-goto-setup');
    if (emptyBtn) {
      emptyBtn.addEventListener('click', () => {
        ui.activeTab = 'setup';
        render();
      });
    }

    const gotoJudgesSidebar = document.querySelector('#live-standings-card [data-action="goto-judges"]');
    if (gotoJudgesSidebar) {
      gotoJudgesSidebar.addEventListener('click', () => {
        ui.activeTab = 'judges';
        ui.judgesFilter = 'discrepancies';
        render();
      });
    }

    if (gala.races.length === 0) return;

    const raceIdx = Math.max(
      0,
      gala.races.findIndex((r) => r.id === ui.activeRaceId)
    );
    const race = gala.races[raceIdx];

    const prevBtn = document.getElementById('btn-prev-race');
    const nextBtn = document.getElementById('btn-next-race');
    const jumpSel = document.getElementById('race-jump-select');

    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        if (raceIdx > 0) {
          ui.activeRaceId = gala.races[raceIdx - 1].id;
          render();
        }
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        if (raceIdx < gala.races.length - 1) {
          ui.activeRaceId = gala.races[raceIdx + 1].id;
          render();
        }
      });
    }
    if (jumpSel) {
      jumpSel.addEventListener('change', (e) => {
        ui.activeRaceId = e.target.value;
        render();
      });
    }

    const openJudges = () => {
      ui.judgesRaceId = race.id;
      ui.activeTab = 'judges';
      render();
    };
    const openJudgesBtn = document.getElementById('btn-open-race-judges');
    const bannerJudgesBtn = document.getElementById('btn-banner-judges');
    if (openJudgesBtn) openJudgesBtn.addEventListener('click', openJudges);
    if (bannerJudgesBtn) bannerJudgesBtn.addEventListener('click', openJudges);

    const toggleOverridesBtn = document.getElementById('btn-toggle-lane-overrides');
    if (toggleOverridesBtn) {
      toggleOverridesBtn.addEventListener('click', () => {
        ui.showLaneOverrides = !ui.showLaneOverrides;
        render();
      });
    }

    const clearBtn = document.getElementById('btn-clear-race-times');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        if (!confirm(`Clear all times, flags, and judges order for Race #${race.number}?`)) return;
        race.entries = {};
        race.judgesOrder = {};
        persist();
        showToast(`Race #${race.number} cleared`, 'success');
        render();
      });
    }

    // Inline Speeding Ticket time update
    const stInput = document.getElementById('capture-st-input');
    if (stInput) {
      stInput.addEventListener('input', (e) => {
        const parsed = E.parseTime(e.target.value);
        stInput.classList.toggle('invalid', !parsed.valid);
        if (parsed.valid) {
          race.speedingTicketTime = e.target.value.trim();
          persist();
          updateRaceRowVisuals(gala, race, 'cap');
        }
      });
      stInput.addEventListener('blur', (e) => {
        const parsed = E.parseTime(e.target.value);
        if (parsed.valid) {
          race.speedingTicketTime = parsed.normalized;
          e.target.value = parsed.normalized;
          persist();
          updateRaceRowVisuals(gala, race, 'cap');
        } else {
          showToast('Speeding Ticket: ' + parsed.error, 'error');
        }
      });
      stInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.target.blur();
        }
      });
    }

    bindRaceTimeEditorHandlers(document.getElementById('capture-tbody'), gala, race, 'cap');
  }

  /* =========================================================================
   * VIEW 3: JUDGES REVIEW & DISCREPANCY VERIFICATION
   * ========================================================================= */
  function renderJudgesView(gala, galaCalc) {
    if (gala.races.length === 0) {
      return `
        <div class="card">
          <div class="empty-state">
            <h3>No Races Available for Judges Review</h3>
            <p>Create races in Gala Setup and record times first.</p>
          </div>
        </div>
      `;
    }

    // Filter race list
    const filteredRaces = gala.races.filter((r) => {
      const rc = galaCalc.raceResults[r.id];
      if (ui.judgesFilter === 'completed') return rc.isComplete;
      if (ui.judgesFilter === 'discrepancies') return rc.discrepancyCount > 0;
      if (ui.judgesFilter === 'pending') return rc.hasAnyData && !rc.hasJudgesOrder;
      return true;
    });

    const raceListHtml =
      filteredRaces.length === 0
        ? `<div class="empty-state" style="padding:24px 12px;">No races match this filter.</div>`
        : filteredRaces
            .map((r) => {
              const rc = galaCalc.raceResults[r.id];
              let badge = `<span class="badge badge-ns">No times</span>`;
              if (rc.discrepancyCount > 0) {
                badge = `<span class="badge badge-discrepancy">${rc.discrepancyCount} mismatch</span>`;
              } else if (rc.hasJudgesOrder) {
                badge = `<span class="badge badge-ok">Match ✓</span>`;
              } else if (rc.isComplete) {
                badge = `<span class="badge badge-info">Awaiting judges</span>`;
              } else if (rc.hasAnyData) {
                badge = `<span class="badge badge-ns">Partial</span>`;
              }
              return `
                <button class="race-list-item ${r.id === ui.judgesRaceId ? 'active' : ''}" data-select-judges-race="${escapeHtml(r.id)}">
                  <div style="min-width:0;">
                    <div class="race-list-title">Race #${r.number}: ${escapeHtml(E.formatRaceLabel(r))}</div>
                    <div class="race-list-sub">${rc.entryCount} lanes · ST ${escapeHtml(r.speedingTicketTime || 'None')}</div>
                  </div>
                  ${badge}
                </button>
              `;
            })
            .join('');

    const selectedRace = gala.races.find((r) => r.id === ui.judgesRaceId) || gala.races[0];
    const rc = galaCalc.raceResults[selectedRace.id];

    // Determine next position for Quick-Tap bar
    const assignedPlaces = rc.lanes
      .filter((l) => l.isEntry && l.judgeInputPlace !== null)
      .map((l) => l.judgeInputPlace);
    let nextPlace = 1;
    while (assignedPlaces.includes(nextPlace)) nextPlace++;

    const quickTapButtons = rc.lanes
      .filter((l) => l.isEntry)
      .map((l) => {
        const assigned = l.judgeInputPlace !== null;
        return `
          <button type="button" class="tap-lane-btn ${assigned ? 'assigned' : ''}" data-quick-tap-lane="${l.lane}">
            <span class="team-dot" style="background:${escapeHtml(l.teamColor)}"></span>
            <span>Lane ${l.lane}</span>
            ${assigned ? `<span class="badge badge-info" style="background:rgba(255,255,255,0.2);color:#fff;border:none;">${escapeHtml(E.formatOrdinal(l.judgeInputPlace))}</span>` : ''}
          </button>
        `;
      })
      .join('');

    // Status Banner
    let statusBannerHtml = '';
    if (!rc.hasAnyData) {
      statusBannerHtml = `
        <div class="alert-banner info">
          <div><strong>No times recorded yet for this race.</strong> Enter times in Race Capture or click <em>Edit Race Times</em> above.</div>
        </div>
      `;
    } else if (!rc.hasJudgesOrder) {
      statusBannerHtml = `
        <div class="alert-banner info">
          <div><strong>Awaiting Judges Finishing Order.</strong> Tap lanes below in finishing order or pick positions in the table to verify against captured times.</div>
        </div>
      `;
    } else if (rc.discrepancyCount > 0) {
      statusBannerHtml = `
        <div class="alert-banner danger">
          <div>
            <strong>${rc.discrepancyCount} Discrepancy Flagged!</strong>
            The Judges finishing order produces different places or points than the captured times. Review the highlighted rows below or click <strong>Edit Race Times</strong> to adjust times and recalculate automatically.
          </div>
        </div>
      `;
    } else {
      statusBannerHtml = `
        <div class="alert-banner success">
          <div><strong>Verified — Judges Order &amp; Times Match!</strong> Finishing order, Speeding Tickets, and team points agree across all lanes.</div>
        </div>
      `;
    }

    // Inline Edit Times Drawer
    const editDrawerHtml = ui.judgesEditingTimes
      ? `
        <div class="inline-edit-panel">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
            <div>
              <strong>Edit Race #${selectedRace.number} Times &amp; Flags</strong>
              <div class="small muted">Changes immediately re-run Speeding Ticket checks, finishing order, points, discrepancies, and running team totals.</div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              <label class="small muted" for="judges-st-edit">ST:</label>
              <input id="judges-st-edit" class="input mono" style="width:110px;padding:4px 8px;" value="${escapeHtml(
                selectedRace.speedingTicketTime || ''
              )}" placeholder="MM:SS.ms" />
              <button class="btn btn-primary btn-sm" id="btn-close-judges-edit">Done Editing</button>
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th style="width:54px;">Lane</th>
                  <th>Team</th>
                  <th style="width:150px;">Time (MM:SS.ms)</th>
                  <th style="width:105px;">Flags</th>
                  <th>Status / ST</th>
                  <th class="text-center" style="width:80px;">Time Place</th>
                  <th class="text-right" style="width:70px;">Points</th>
                </tr>
              </thead>
              <tbody id="judges-edit-tbody">
                ${renderCaptureRows(gala, selectedRace, rc, 'jedit')}
              </tbody>
            </table>
          </div>
        </div>
      `
      : '';

    // Comparison Table Rows
    const placeOptionsHtml = (selectedVal) => {
      let opts = `<option value="">—</option>`;
      for (let p = 1; p <= Math.max(rc.entryCount, gala.laneCount); p++) {
        opts += `<option value="${p}" ${selectedVal === p ? 'selected' : ''}>${E.formatOrdinal(p)}</option>`;
      }
      return opts;
    };

    const comparisonRows = rc.lanes
      .filter((l) => l.isParticipating)
      .map((lane) => {
        const rowCls = lane.hasDiscrepancy
          ? 'row-discrepancy'
          : lane.isNS
          ? 'row-ns'
          : lane.isDQ
          ? 'row-dq'
          : lane.isST
          ? 'row-st'
          : '';

        const judgeInputCell = lane.isNS
          ? `<span class="badge badge-ns">NS</span>`
          : `<select class="select judge-select" data-judge-place="${lane.lane}" aria-label="Judges finish position for Lane ${lane.lane}">
              ${placeOptionsHtml(lane.judgeInputPlace)}
            </select>`;

        const discrepancyCell = !rc.hasJudgesOrder
          ? `<span class="muted small">—</span>`
          : lane.isNS
          ? `<span class="muted small">NS (0 pts)</span>`
          : lane.hasDiscrepancy
          ? `<div>
              <span class="badge badge-discrepancy">Discrepancy</span>
              ${lane.discrepancyDetails.map((d) => `<div class="field-error" style="margin-top:3px;">${escapeHtml(d)}</div>`).join('')}
            </div>`
          : `<span class="badge badge-ok">Match ✓</span>`;

        return `
          <tr class="${rowCls}">
            <td><span class="lane-num-badge">${lane.lane}</span></td>
            <td>
              <span class="team-pill"><span class="team-dot" style="background:${escapeHtml(lane.teamColor)}"></span>${escapeHtml(lane.teamName)}</span>
              ${lane.isDQ && lane.dqReason ? `<div class="field-error">DQ: ${escapeHtml(lane.dqReason)}</div>` : ''}
            </td>
            <td class="mono">
              ${lane.isNS ? '<span class="badge badge-ns">NS</span>' : lane.timeMs !== null ? escapeHtml(E.formatTimeMs(lane.timeMs)) : '<span class="muted">—</span>'}
              <div style="margin-top:3px;">${lane.isNS ? '' : renderLaneStatusBadges(lane)}</div>
            </td>
            <td class="text-center">
              ${renderPlaceBadge(lane.place, lane.isTied)}
              <div class="small mono" style="margin-top:3px;"><strong>${escapeHtml(E.formatPoints(lane.points))} pts</strong></div>
            </td>
            <td class="text-center">${judgeInputCell}</td>
            <td class="text-center">
              ${rc.hasJudgesOrder ? renderPlaceBadge(lane.judgePlace, lane.judgeIsTied) : '<span class="muted">—</span>'}
              <div class="small mono" style="margin-top:3px;"><strong>${rc.hasJudgesOrder ? escapeHtml(E.formatPoints(lane.judgePoints)) + ' pts' : '—'}</strong></div>
            </td>
            <td>${discrepancyCell}</td>
          </tr>
        `;
      })
      .join('');

    return `
      <div class="judges-grid">
        <!-- Left Race List -->
        <aside class="card sticky-sidebar" id="judges-sidebar-card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Judges Verification</h2>
              <div class="card-subtitle">${galaCalc.summary.judgesVerifiedRaces} matched · ${galaCalc.summary.racesWithDiscrepancies} flagged</div>
            </div>
          </div>
          <div class="filter-pills">
            <button class="filter-pill ${ui.judgesFilter === 'all' ? 'active' : ''}" data-jfilter="all">All (${gala.races.length})</button>
            <button class="filter-pill ${ui.judgesFilter === 'completed' ? 'active' : ''}" data-jfilter="completed">Completed (${galaCalc.summary.completedRaces})</button>
            <button class="filter-pill ${ui.judgesFilter === 'discrepancies' ? 'active' : ''}" data-jfilter="discrepancies">Discrepancies (${galaCalc.summary.racesWithDiscrepancies})</button>
            <button class="filter-pill ${ui.judgesFilter === 'pending' ? 'active' : ''}" data-jfilter="pending">Pending</button>
          </div>
          <div style="max-height:68vh;overflow-y:auto;">
            ${raceListHtml}
          </div>
        </aside>

        <!-- Right Judges Comparison Detail -->
        <section class="card">
          <div class="card-header">
            <div>
              <h1 class="card-title">Race #${selectedRace.number}: ${escapeHtml(E.formatRaceLabel(selectedRace))}</h1>
              <div class="card-subtitle">
                Speeding Ticket: <strong class="mono">${escapeHtml(selectedRace.speedingTicketTime || 'None')}</strong> ·
                Lanes: <strong>${rc.entryCount}</strong> (incl. ${rc.stCount} ST, ${rc.dqCount} DQ, ${rc.nsCount} NS)
              </div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn btn-sm ${ui.judgesEditingTimes ? 'btn-primary' : ''}" id="btn-toggle-judges-edit">
                ${ui.judgesEditingTimes ? 'Hide Time Editor' : '✎ Edit Race Times'}
              </button>
              <button class="btn btn-sm" id="btn-copy-time-order" ${rc.timedCount === 0 ? 'disabled' : ''} title="Pre-fill Judges order from captured times">Copy Time Order</button>
              <button class="btn btn-sm btn-danger" id="btn-clear-judges-order" ${!rc.hasJudgesOrder ? 'disabled' : ''}>Clear Order</button>
            </div>
          </div>

          <div class="card-body">
            <div id="judges-status-banner">${statusBannerHtml}</div>
            ${editDrawerHtml}

            <!-- Quick-Tap Finish Order Strip -->
            ${
              rc.entryCount > 0
                ? `<div class="quick-tap-bar">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                      <span class="small"><strong>Quick-Tap Wall Finish Order:</strong> Click lanes in the order Judges saw them finish (next: <strong>${escapeHtml(
                        E.formatOrdinal(nextPlace)
                      )}</strong>). Click an assigned lane to undo it.</span>
                    </div>
                    <div class="quick-tap-buttons">${quickTapButtons}</div>
                  </div>`
                : ''
            }

            <!-- Side-by-Side Comparison Table -->
            <div class="table-wrap" id="judges-comparison-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th style="width:54px;">Lane</th>
                    <th>Team</th>
                    <th>Captured Time &amp; ST/DQ</th>
                    <th class="text-center">Timekeepers<br/><span style="font-weight:500;">Place &amp; Pts</span></th>
                    <th class="text-center">Judges Input<br/><span style="font-weight:500;">Wall Order</span></th>
                    <th class="text-center">Judges Result<br/><span style="font-weight:500;">Place &amp; Pts</span></th>
                    <th>Discrepancy Check</th>
                  </tr>
                </thead>
                <tbody id="judges-comparison-tbody">
                  ${comparisonRows || `<tr><td colspan="7" class="empty-state">No participating lanes in this race.</td></tr>`}
                </tbody>
              </table>
            </div>

            <div class="field section-spacer">
              <label for="judges-notes">Judges / Referee Notes for Race #${selectedRace.number}</label>
              <input id="judges-notes" class="input" type="text" value="${escapeHtml(selectedRace.judgesNotes || '')}" placeholder="e.g. Confirmed photo finish, watch adjusted for Lane 2..." />
            </div>
          </div>
        </section>
      </div>
    `;
  }

  function bindJudgesEvents(gala) {
    if (gala.races.length === 0) return;

    document.querySelectorAll('[data-jfilter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.judgesFilter = btn.dataset.jfilter;
        render();
      });
    });

    document.querySelectorAll('[data-select-judges-race]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.judgesRaceId = btn.dataset.selectJudgesRace;
        ui.judgesEditingTimes = false;
        render();
      });
    });

    const selectedRace = gala.races.find((r) => r.id === ui.judgesRaceId) || gala.races[0];

    const toggleEditBtn = document.getElementById('btn-toggle-judges-edit');
    if (toggleEditBtn) {
      toggleEditBtn.addEventListener('click', () => {
        ui.judgesEditingTimes = !ui.judgesEditingTimes;
        render();
      });
    }

    const closeEditBtn = document.getElementById('btn-close-judges-edit');
    if (closeEditBtn) {
      closeEditBtn.addEventListener('click', () => {
        ui.judgesEditingTimes = false;
        render();
      });
    }

    // Inline time editor inside Judges Review
    if (ui.judgesEditingTimes) {
      const stEdit = document.getElementById('judges-st-edit');
      if (stEdit) {
        stEdit.addEventListener('blur', (e) => {
          const parsed = E.parseTime(e.target.value);
          if (parsed.valid) {
            selectedRace.speedingTicketTime = parsed.normalized;
            e.target.value = parsed.normalized;
            persist();
            showToast('Speeding Ticket updated — recalculated', 'success');
            render();
          } else {
            showToast('Speeding Ticket: ' + parsed.error, 'error');
          }
        });
        stEdit.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.target.blur();
          }
        });
      }

      bindRaceTimeEditorHandlers(
        document.getElementById('judges-edit-tbody'),
        gala,
        selectedRace,
        'jedit',
        () => {
          // Live-refresh the comparison banner, table, and topbar without disturbing focused input
          const updatedGalaCalc = E.calculateGala(gala);
          renderTopbar(updatedGalaCalc);
          const freshHtml = renderJudgesView(gala, updatedGalaCalc);
          const temp = document.createElement('div');
          temp.innerHTML = freshHtml;
          const newBanner = temp.querySelector('#judges-status-banner');
          const curBanner = document.getElementById('judges-status-banner');
          if (newBanner && curBanner) curBanner.innerHTML = newBanner.innerHTML;
          const newSidebar = temp.querySelector('#judges-sidebar-card');
          const curSidebar = document.getElementById('judges-sidebar-card');
          if (newSidebar && curSidebar) {
            curSidebar.innerHTML = newSidebar.innerHTML;
            curSidebar.querySelectorAll('[data-jfilter]').forEach((btn) => {
              btn.addEventListener('click', () => {
                ui.judgesFilter = btn.dataset.jfilter;
                render();
              });
            });
            curSidebar.querySelectorAll('[data-select-judges-race]').forEach((btn) => {
              btn.addEventListener('click', () => {
                ui.judgesRaceId = btn.dataset.selectJudgesRace;
                ui.judgesEditingTimes = false;
                render();
              });
            });
          }
          const newTbody = temp.querySelector('#judges-comparison-tbody');
          const curTbody = document.getElementById('judges-comparison-tbody');
          if (newTbody && curTbody) {
            curTbody.innerHTML = newTbody.innerHTML;
            curTbody.querySelectorAll('[data-judge-place]').forEach((sel) => {
              sel.addEventListener('change', (ev) => {
                const laneKey = ev.target.dataset.judgePlace;
                selectedRace.judgesOrder = selectedRace.judgesOrder || {};
                if (ev.target.value === '') delete selectedRace.judgesOrder[laneKey];
                else selectedRace.judgesOrder[laneKey] = Number(ev.target.value);
                persist();
                render();
              });
            });
          }
        }
      );
    }

    // Quick-tap lane buttons
    document.querySelectorAll('[data-quick-tap-lane]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const laneKey = btn.dataset.quickTapLane;
        selectedRace.judgesOrder = selectedRace.judgesOrder || {};
        if (selectedRace.judgesOrder[laneKey]) {
          delete selectedRace.judgesOrder[laneKey];
        } else {
          const used = Object.values(selectedRace.judgesOrder).map(Number);
          let nextP = 1;
          while (used.includes(nextP)) nextP++;
          selectedRace.judgesOrder[laneKey] = nextP;
        }
        persist();
        render();
      });
    });

    // Individual Judges place dropdowns (supports ties!)
    document.querySelectorAll('[data-judge-place]').forEach((sel) => {
      sel.addEventListener('change', (e) => {
        const laneKey = e.target.dataset.judgePlace;
        selectedRace.judgesOrder = selectedRace.judgesOrder || {};
        if (e.target.value === '') {
          delete selectedRace.judgesOrder[laneKey];
        } else {
          selectedRace.judgesOrder[laneKey] = Number(e.target.value);
        }
        persist();
        render();
      });
    });

    // Copy time order button
    const copyTimeBtn = document.getElementById('btn-copy-time-order');
    if (copyTimeBtn) {
      copyTimeBtn.addEventListener('click', () => {
        const rc = E.calculateRace(gala, selectedRace);
        selectedRace.judgesOrder = {};
        rc.lanes.forEach((l) => {
          if (l.isEntry && l.rawTimePlace !== null) {
            selectedRace.judgesOrder[String(l.lane)] = l.rawTimePlace;
          }
        });
        persist();
        showToast('Pre-filled Judges order from captured times', 'success');
        render();
      });
    }

    // Clear judges order
    const clearJudgesBtn = document.getElementById('btn-clear-judges-order');
    if (clearJudgesBtn) {
      clearJudgesBtn.addEventListener('click', () => {
        selectedRace.judgesOrder = {};
        persist();
        render();
      });
    }

    // Judges notes
    const notesInput = document.getElementById('judges-notes');
    if (notesInput) {
      notesInput.addEventListener('input', (e) => {
        selectedRace.judgesNotes = e.target.value;
        persist();
      });
    }
  }

  /* =========================================================================
   * VIEW 4: STANDINGS, RACE MATRIX & AUDIT LOGS
   * ========================================================================= */
  function renderStandingsView(gala, galaCalc) {
    const standings = galaCalc.standings;
    const summary = galaCalc.summary;

    const standingsRows = standings
      .map((t) => {
        const diff = Math.round((t.judgesPoints - t.points) * 100) / 100;
        return `
          <tr>
            <td>${renderPlaceBadge(t.rank, t.isTied)}</td>
            <td>
              <span class="team-pill"><span class="team-dot" style="background:${escapeHtml(t.color)}"></span>${escapeHtml(t.name)}</span>
            </td>
            <td class="text-right mono"><strong style="font-size:16px;">${escapeHtml(E.formatPoints(t.points))}</strong></td>
            <td class="text-right mono">
              ${escapeHtml(E.formatPoints(t.judgesPoints))}
              ${
                diff !== 0
                  ? `<span class="badge badge-discrepancy" style="margin-left:5px;">${diff > 0 ? '+' : ''}${escapeHtml(E.formatPoints(diff))}</span>`
                  : ''
              }
            </td>
            <td class="text-center mono">${t.racesScored}</td>
            <td class="text-center mono">${t.firstPlaces}</td>
            <td class="text-center mono">${t.stCount > 0 ? `<span class="badge badge-st">${t.stCount}</span>` : '0'}</td>
            <td class="text-center mono">${t.dqCount > 0 ? `<span class="badge badge-dq">${t.dqCount}</span>` : '0'}</td>
            <td class="text-center mono">${t.nsCount}</td>
          </tr>
        `;
      })
      .join('');

    // Race-by-Race Matrix
    const matrixHeaders = gala.races
      .map(
        (r) =>
          `<th class="text-center" title="Race #${r.number}: ${escapeHtml(E.formatRaceLabel(r))}">
            <button class="btn btn-xs" style="border:none;background:transparent;padding:2px 4px;" data-matrix-race="${escapeHtml(r.id)}">R${r.number}</button>
          </th>`
      )
      .join('');

    const matrixRows = standings
      .map((t) => {
        const cells = gala.races
          .map((r) => {
            const pts = t.racePoints[r.id];
            if (pts === undefined) return `<td class="matrix-cell muted">—</td>`;
            return `<td class="matrix-cell ${pts > 0 ? 'nonzero' : 'muted'}">${escapeHtml(E.formatPoints(pts))}</td>`;
          })
          .join('');
        return `
          <tr>
            <td style="white-space:nowrap;">
              <span class="team-pill"><span class="team-dot" style="background:${escapeHtml(t.color)}"></span>${escapeHtml(t.name)}</span>
            </td>
            ${cells}
            <td class="text-right mono"><strong>${escapeHtml(E.formatPoints(t.points))}</strong></td>
          </tr>
        `;
      })
      .join('');

    const stLogRows =
      galaCalc.stLog.length === 0
        ? `<tr><td colspan="5" class="muted text-center" style="padding:18px;">No Speeding Tickets recorded.</td></tr>`
        : galaCalc.stLog
            .map(
              (item) => `
                <tr>
                  <td><strong>#${item.raceNumber}</strong> ${escapeHtml(item.raceLabel)}</td>
                  <td>Lane ${item.lane}</td>
                  <td><span class="team-pill"><span class="team-dot" style="background:${escapeHtml(item.teamColor)}"></span>${escapeHtml(item.teamName)}</span></td>
                  <td class="mono"><strong>${escapeHtml(item.timeStr)}</strong></td>
                  <td class="mono"><span class="badge badge-st" style="white-space:normal;">Limit ${escapeHtml(item.stTimeStr)} (${escapeHtml(item.diffStr)})</span></td>
                </tr>
              `
            )
            .join('');

    const dqLogRows =
      galaCalc.dqLog.length === 0
        ? `<tr><td colspan="5" class="muted text-center" style="padding:18px;">No Disqualifications recorded.</td></tr>`
        : galaCalc.dqLog
            .map(
              (item) => `
                <tr>
                  <td><strong>#${item.raceNumber}</strong> ${escapeHtml(item.raceLabel)}</td>
                  <td>Lane ${item.lane}</td>
                  <td><span class="team-pill"><span class="team-dot" style="background:${escapeHtml(item.teamColor)}"></span>${escapeHtml(item.teamName)}</span></td>
                  <td class="mono">${escapeHtml(item.timeStr)}</td>
                  <td><span class="badge badge-dq">DQ</span> ${escapeHtml(item.reason)}</td>
                </tr>
              `
            )
            .join('');

    return `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Races Completed</div>
          <div class="kpi-value">${summary.completedRaces} / ${summary.totalRaces}</div>
          <div class="kpi-sub">${escapeHtml(gala.name)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Current Leader</div>
          <div class="kpi-value" style="font-size:19px;">${standings[0] ? escapeHtml(standings[0].name) : '—'}</div>
          <div class="kpi-sub">${standings[0] ? escapeHtml(E.formatPoints(standings[0].points)) + ' points' : 'No teams'}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Speeding Tickets / DQs</div>
          <div class="kpi-value">${summary.totalSTs} ST · ${summary.totalDQs} DQ</div>
          <div class="kpi-sub">0 pts awarded for ST &amp; DQ</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Judges Verification</div>
          <div class="kpi-value" style="color:${summary.racesWithDiscrepancies > 0 ? 'var(--red)' : 'var(--green)'}">
            ${summary.racesWithDiscrepancies > 0 ? `${summary.racesWithDiscrepancies} Flagged` : `${summary.judgesVerifiedRaces} Matched`}
          </div>
          <div class="kpi-sub">${summary.totalDiscrepancies} lane discrepancy(s) total</div>
        </div>
      </div>

      <!-- Overall Team Standings -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Team Standings</h2>
            <div class="card-subtitle">${escapeHtml(gala.name)} · ${escapeHtml(formatDateFriendly(gala.date))}</div>
          </div>
          <div class="no-print" style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-sm" id="btn-standings-csv">Export CSV</button>
            <button class="btn btn-sm" id="btn-standings-print">Print Summary</button>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th style="width:72px;">Rank</th>
                <th>Team</th>
                <th class="text-right">Points (Times)</th>
                <th class="text-right">Points (w/ Judges)</th>
                <th class="text-center">Races</th>
                <th class="text-center">1st Places</th>
                <th class="text-center">ST</th>
                <th class="text-center">DQ</th>
                <th class="text-center">NS</th>
              </tr>
            </thead>
            <tbody>
              ${standingsRows || `<tr><td colspan="9" class="empty-state">No teams configured.</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>

      <!-- Race-by-Race Matrix -->
      ${
        gala.races.length > 0
          ? `<section class="card section-spacer">
              <div class="card-header">
                <div>
                  <h2 class="card-title">Race-by-Race Points Breakdown</h2>
                  <div class="card-subtitle">Click any race column header (R1, R2...) to open that race in Race Capture.</div>
                </div>
              </div>
              <div class="table-wrap">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>Team</th>
                      ${matrixHeaders}
                      <th class="text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>${matrixRows}</tbody>
                </table>
              </div>
            </section>`
          : ''
      }

      <!-- Speeding Tickets & DQ Logs -->
      <div class="setup-grid section-spacer">
        <section class="card">
          <div class="card-header">
            <h2 class="card-title">Speeding Tickets Log (${galaCalc.stLog.length})</h2>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Race</th>
                  <th>Lane</th>
                  <th>Team</th>
                  <th>Time</th>
                  <th>Speeding Ticket</th>
                </tr>
              </thead>
              <tbody>${stLogRows}</tbody>
            </table>
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <h2 class="card-title">Disqualifications (DQ) Log (${galaCalc.dqLog.length})</h2>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Race</th>
                  <th>Lane</th>
                  <th>Team</th>
                  <th>Time</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>${dqLogRows}</tbody>
            </table>
          </div>
        </section>
      </div>
    `;
  }

  function bindStandingsEvents(gala) {
    const csvBtn = document.getElementById('btn-standings-csv');
    if (csvBtn) csvBtn.addEventListener('click', () => S.exportGalaCsv(gala));

    const printBtn = document.getElementById('btn-standings-print');
    if (printBtn) printBtn.addEventListener('click', () => window.print());

    document.querySelectorAll('[data-matrix-race]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.activeRaceId = btn.dataset.matrixRace;
        ui.activeTab = 'capture';
        render();
      });
    });
  }

  /* =========================================================================
   * Modal: New Gala Wizard
   * ========================================================================= */
  function openNewGalaModal() {
    const modal = document.getElementById('modal-root');
    if (!modal) return;
    modal.hidden = false;
    modal.innerHTML = `
      <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="new-gala-title">
        <div class="modal-header">
          <h3 id="new-gala-title" style="margin:0;font-size:16px;">Create New Swimming Gala</h3>
          <button class="btn btn-xs" id="btn-close-modal">✕</button>
        </div>
        <form id="new-gala-form">
          <div class="modal-body">
            <div class="field" style="margin-bottom:12px;">
              <label for="ng-name">Gala Name</label>
              <input id="ng-name" class="input" type="text" required placeholder="e.g. Spring Inter-Club Gala 2026" />
            </div>
            <div class="form-row">
              <div class="field">
                <label for="ng-date">Gala Date</label>
                <input id="ng-date" class="input" type="date" value="${escapeHtml(S.todayIso())}" required />
              </div>
              <div class="field">
                <label for="ng-lanes">Number of Lanes (1–8)</label>
                <select id="ng-lanes" class="select">
                  ${[2, 3, 4, 5, 6, 7, 8]
                    .map((n) => `<option value="${n}" ${n === 6 ? 'selected' : ''}>${n} Lanes</option>`)
                    .join('')}
                </select>
              </div>
            </div>
            <div class="field">
              <label for="ng-teams">Initial Number of Teams (1–8)</label>
              <select id="ng-teams" class="select">
                ${[2, 3, 4, 5, 6, 7, 8]
                  .map((n) => `<option value="${n}" ${n === 6 ? 'selected' : ''}>${n} Teams</option>`)
                  .join('')}
              </select>
              <span class="field-hint">You can rename teams, customize lane assignments, and add up to 60 races on the next screen.</span>
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-sm" id="btn-cancel-modal">Cancel</button>
            <button type="submit" class="btn btn-primary btn-sm">Create Gala</button>
          </div>
        </form>
      </div>
    `;

    const closeModal = () => {
      modal.hidden = true;
      modal.innerHTML = '';
    };

    document.getElementById('btn-close-modal').addEventListener('click', closeModal);
    document.getElementById('btn-cancel-modal').addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });

    const nameField = document.getElementById('ng-name');
    if (nameField) nameField.focus();

    document.getElementById('new-gala-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('ng-name').value.trim() || 'Untitled Gala';
      const date = document.getElementById('ng-date').value || S.todayIso();
      const laneCount = Number(document.getElementById('ng-lanes').value) || 6;
      const teamCount = Number(document.getElementById('ng-teams').value) || 6;

      const gala = S.createEmptyGala(name, date);
      gala.laneCount = Math.min(E.MAX_LANES, Math.max(1, laneCount));
      gala.teams = [];
      gala.laneAssignments = {};
      for (let i = 0; i < Math.min(E.MAX_TEAMS, teamCount); i++) {
        gala.teams.push({
          id: S.uid('team'),
          name: `Team ${i + 1}`,
          color: E.TEAM_COLORS[i % E.TEAM_COLORS.length]
        });
      }
      for (let l = 1; l <= gala.laneCount; l++) {
        gala.laneAssignments[String(l)] = gala.teams[l - 1] ? gala.teams[l - 1].id : '';
      }

      ui.state.galas.unshift(gala);
      ui.state.activeGalaId = gala.id;
      ui.activeTab = 'setup';
      ui.activeRaceId = null;
      ui.judgesRaceId = null;
      persist();
      closeModal();
      showToast(`Created "${gala.name}"`, 'success');
      render();
    });
  }

  /* =========================================================================
   * App Bootstrap & Static Event Listeners
   * ========================================================================= */
  function init() {
    ui.state = S.loadState();

    // Navigation tabs
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.activeTab = btn.dataset.tab;
        ui.judgesEditingTimes = false;
        render();
      });
    });

    // Gala switcher
    document.getElementById('gala-selector').addEventListener('change', (e) => {
      ui.state.activeGalaId = e.target.value;
      ui.activeRaceId = null;
      ui.judgesRaceId = null;
      ui.editingRaceId = null;
      ui.judgesEditingTimes = false;
      persist();
      render();
    });

    // New gala button
    document.getElementById('btn-new-gala').addEventListener('click', openNewGalaModal);

    // Data menu dropdown
    const dataBtn = document.getElementById('btn-data-menu');
    const dataMenu = document.getElementById('data-menu');
    dataBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = dataMenu.hidden;
      dataMenu.hidden = !willOpen;
      dataBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    });
    document.addEventListener('click', () => {
      if (!dataMenu.hidden) {
        dataMenu.hidden = true;
        dataBtn.setAttribute('aria-expanded', 'false');
      }
    });

    document.getElementById('btn-export-csv').addEventListener('click', () => {
      S.exportGalaCsv(getActiveGala());
      showToast('Exported gala results to CSV', 'success');
    });

    document.getElementById('btn-export-json').addEventListener('click', () => {
      S.exportGalaJson(getActiveGala());
      showToast('Exported gala backup to JSON', 'success');
    });

    document.getElementById('input-import-json').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          const importedGala = parsed && parsed.gala ? parsed.gala : parsed;
          if (!importedGala || !Array.isArray(importedGala.teams) || !Array.isArray(importedGala.races)) {
            throw new Error('Invalid gala backup file');
          }
          importedGala.id = S.uid('gala');
          ui.state.galas.unshift(importedGala);
          ui.state.activeGalaId = importedGala.id;
          persist();
          showToast(`Imported "${importedGala.name}"`, 'success');
          render();
        } catch (err) {
          showToast('Import failed: ' + err.message, 'error');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    document.getElementById('btn-load-sample').addEventListener('click', () => {
      const sample = S.createSampleGala();
      sample.id = S.uid('gala');
      ui.state.galas.unshift(sample);
      ui.state.activeGalaId = sample.id;
      ui.activeTab = 'capture';
      ui.activeRaceId = sample.races[0].id;
      persist();
      showToast('Loaded Sample Gala', 'success');
      render();
    });

    document.getElementById('btn-delete-gala').addEventListener('click', () => {
      const gala = getActiveGala();
      if (!confirm(`Permanently delete "${gala.name}"?`)) return;
      ui.state.galas = ui.state.galas.filter((g) => g.id !== gala.id);
      if (ui.state.galas.length === 0) {
        const fresh = S.createEmptyGala('New Swimming Gala', S.todayIso());
        ui.state.galas.push(fresh);
      }
      ui.state.activeGalaId = ui.state.galas[0].id;
      ui.activeRaceId = null;
      ui.judgesRaceId = null;
      persist();
      showToast('Gala deleted', 'success');
      render();
    });

    render();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
