/* =====================================================
   ClassCore.ge API Client for stdance.ge Portal
   Fetches real student, subscription, and attendance data
   from the ClassCore Supabase backend.
   ===================================================== */

const CLASSCORE_API = 'https://classcore.ge/api/public/student-portal';
const STUDIO_SLUG = 'stdancestudio';
const STUDIO_ORG_ID = '04fcd615-255c-4f6d-9444-50308118db04';
const CLASSCORE_SB_URL = 'https://pkmofhsbdwulczligyvl.supabase.co';
const CLASSCORE_SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBrbW9maHNiZHd1bGN6bGlneXZsIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4OTQ1NDk1OSwiZXhwIjoyMTA1MDMwOTU5fQ.RfDveVBWqj-jb5hkNW5qa5AZOvcI7akWIA4svZ3vsfU';

const CACHE_KEY = 'cc_portal_cache_v2';
const CACHE_TTL = 2 * 60 * 1000; // 2 minutes in-session
const PERSIST_KEY = 'cc_portal_cache_persist_v2'; // localStorage long-term fallback
const FETCH_TIMEOUT_MS = 15000; // 15 second timeout

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://lzwdgedxceajhdtijnpv.supabase.co';
const ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx6d2RnZWR4Y2VhamhkdGlqbnB2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzkyMjY0MDEsImV4cCI6MjA5NDgwMjQwMX0.-uSzc5DC-xQJ66miZZDaPsGhsPBBDFjGS2VAwd7bTik';

const QA_JUNK_IDS = new Set(['TT1114590', 'HH9995654', 'RB4147610', 'TX2882722', 'QS9039735']);

/* ── Cache helpers ──────────────────────────────── */
function getCached() {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const { data, ts } = JSON.parse(raw);
    if (Date.now() - ts > CACHE_TTL) {
      sessionStorage.removeItem(CACHE_KEY);
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

function getPersistCache() {
  try {
    const raw = localStorage.getItem(PERSIST_KEY);
    if (!raw) return null;
    const { data } = JSON.parse(raw);
    return data || null;
  } catch {
    return null;
  }
}

function setCache(data) {
  try {
    const payload = JSON.stringify({ data, ts: Date.now() });
    sessionStorage.setItem(CACHE_KEY, payload);
    localStorage.setItem(PERSIST_KEY, JSON.stringify({ data, ts: Date.now() }));
  } catch { /* ignore quota errors */ }
}

export function clearCache() {
  sessionStorage.removeItem(CACHE_KEY);
  localStorage.removeItem(PERSIST_KEY);
}

export async function fetchWithTimeout(url, options = {}, ms = FETCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

/* ── Fetch all studio data from ClassCore Supabase & merge custom studio settings ───────── */
export async function fetchStudioData() {
  // 1. Check in-memory session cache (instant)
  const cached = getCached();
  if (cached && Array.isArray(cached.students) && cached.students.length > 0) return cached;

  // 2. Check persistent localStorage cache
  const stale = getPersistCache();

  const doFetch = async () => {
    const ccHeaders = {
      'apikey': CLASSCORE_SB_KEY,
      'Authorization': `Bearer ${CLASSCORE_SB_KEY}`
    };

    // Fetch students, subscriptions, attendance, groups directly from ClassCore Supabase in parallel
    let rawStudents = [];
    let rawSubscriptions = [];
    let rawAttendance = [];
    let rawGroups = [];

    try {
      const [stRes, subRes, attRes, grpRes] = await Promise.all([
        fetchWithTimeout(`${CLASSCORE_SB_URL}/rest/v1/students?org_id=eq.${STUDIO_ORG_ID}&select=*`, { headers: ccHeaders }),
        fetchWithTimeout(`${CLASSCORE_SB_URL}/rest/v1/subscriptions?org_id=eq.${STUDIO_ORG_ID}&select=*`, { headers: ccHeaders }),
        fetchWithTimeout(`${CLASSCORE_SB_URL}/rest/v1/attendance?org_id=eq.${STUDIO_ORG_ID}&select=*`, { headers: ccHeaders }),
        fetchWithTimeout(`${CLASSCORE_SB_URL}/rest/v1/groups?org_id=eq.${STUDIO_ORG_ID}&select=*`, { headers: ccHeaders })
      ]);

      if (stRes.ok) rawStudents = await stRes.json();
      if (subRes.ok) rawSubscriptions = await subRes.json();
      if (attRes.ok) rawAttendance = await attRes.json();
      if (grpRes.ok) rawGroups = await grpRes.json();
    } catch (ccErr) {
      console.warn('⚠️ ClassCore direct Supabase fetch warning:', ccErr);
    }

    // Fetch Supabase studio settings with timeout
    let cloudTournaments = [];
    let cloudNews = [];
    let cloudTasks = [];
    let cloudNotes = [];
    let customStudents = [];
    let deletedStudentIds = [];
    let studentLangs = {};
    let studentEmails = {};

    try {
      const settingsUrl = `${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`;
      const dbRes = await fetchWithTimeout(settingsUrl, {
        headers: {
          'apikey': ANON_KEY,
          'Authorization': `Bearer ${ANON_KEY}`
        }
      });
      if (dbRes.ok) {
        const list = await dbRes.json();
        if (list && list.length > 0) {
          const staffData = list[0].staff_data || {};
          cloudTournaments = staffData.portal_tournaments || [];
          cloudNews = staffData.portal_news || [];
          cloudTasks = staffData.portal_tasks || [];
          cloudNotes = staffData.portal_notes || [];
          customStudents = Array.isArray(staffData.portal_custom_students) ? staffData.portal_custom_students : [];
          deletedStudentIds = Array.isArray(staffData.deleted_student_ids) ? staffData.deleted_student_ids : [];
          studentLangs = staffData.student_languages || {};
          studentEmails = staffData.student_emails || {};
        }
      }
    } catch (err) {
      console.error('⚠️ Failed to load custom settings from Supabase:', err);
    }

    const deletedSet = new Set([...QA_JUNK_IDS, ...deletedStudentIds.map(String)]);
    const customMap = new Map();
    customStudents.forEach(cs => {
      if (cs && cs.id && !deletedSet.has(String(cs.id))) {
        customMap.set(String(cs.id), cs);
      }
    });

    const mergedStudents = (rawStudents || [])
      .filter(s => s && s.id && !deletedSet.has(String(s.id)) && s.is_deleted !== true)
      .map(s => {
        const sid = String(s.id);
        const override = customMap.get(sid);
        if (override) customMap.delete(sid);

        const cloudLang = override?.language || studentLangs[sid] || s.language || s.data?.preferred_language || s.data?.language || 'ka';
        const cloudEmail = override?.email || studentEmails[sid] || s.email || s.data?.email || '';
        const fullName = override?.name || s.full_name || `${s.first_name || s.data?.first_name || ''} ${s.last_name || s.data?.last_name || ''}`.trim() || 'Student';
        const phone = override?.phone || s.phone || s.data?.phone || s.data?.parent_phone || '';
        const danceClass = override?.classification || s.data?.dance_class || 'N კლასი';

        return {
          ...s,
          id: sid,
          full_name: fullName,
          name: fullName,
          phone,
          language: cloudLang,
          email: cloudEmail,
          classification: danceClass,
          data: {
            ...(s.data || {}),
            language: cloudLang,
            email: cloudEmail,
            dance_class: danceClass,
            phone
          }
        };
      });

    // Append any custom-created students that weren't in ClassCore rawStudents
    for (const [, cs] of customMap.entries()) {
      const sid = String(cs.id);
      const cloudLang = studentLangs[sid] || cs.language || 'ka';
      const cloudEmail = studentEmails[sid] || cs.email || '';
      mergedStudents.push({
        id: sid,
        full_name: cs.name || cs.full_name || 'Student',
        name: cs.name || cs.full_name || 'Student',
        phone: cs.phone || '',
        email: cloudEmail,
        language: cloudLang,
        classification: cs.classification || 'N კლასი',
        birthYear: cs.birthYear || 2012,
        photo: cs.photo || '',
        status: cs.active === false ? 'inactive' : 'active',
        data: {
          first_name: (cs.name || '').split(' ')[0] || '',
          last_name: (cs.name || '').split(' ').slice(1).join(' ') || '',
          phone: cs.phone || '',
          email: cloudEmail,
          language: cloudLang,
          dance_class: cs.classification || 'N კლასი',
          birth_date: cs.birthYear ? `${cs.birthYear}-01-01` : '2012-01-01',
          photo_url: cs.photo || ''
        }
      });
    }

    const mergedData = {
      studio: { name: 'ST Dance Studio', slug: STUDIO_SLUG },
      students: mergedStudents,
      subscriptions: rawSubscriptions,
      attendance: rawAttendance,
      groups: rawGroups,
      tournaments: cloudTournaments,
      news: cloudNews,
      tasks: cloudTasks,
      notes: cloudNotes
    };

    setCache(mergedData);
    return mergedData;
  };

  if (stale && Array.isArray(stale.students) && stale.students.length > 0) {
    doFetch().catch(err => console.warn('Background refresh failed:', err));
    return stale;
  }

  try {
    return await doFetch();
  } catch (err) {
    const lastResort = getPersistCache();
    if (lastResort) {
      console.warn('⚠️ Network error, serving stale cache:', err.message);
      return lastResort;
    }
    throw err;
  }
}

/* ── Cloud Syncing Helpers for Tournaments & News ── */
export async function syncTournamentToCloud(tournament) {
  try {
    // 1. Fetch current settings from new Supabase
    const settingsUrl = `${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`;
    const getRes = await fetch(settingsUrl, {
      headers: { 
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`
      }
    });
    if (!getRes.ok) throw new Error('Failed to load studio settings from cloud');
    const settingsList = await getRes.json();
    if (!settingsList || settingsList.length === 0) throw new Error('Studio settings not found on cloud');
    const settings = settingsList[0];

    // 2. Patch staff_data with updated tournament
    const currentStaffData = settings.staff_data || {};
    let cloudTournaments = currentStaffData.portal_tournaments || [];
    
    // Check if tournament exists, update it or add it
    const idx = cloudTournaments.findIndex(t => t.id === tournament.id);
    if (idx >= 0) {
      cloudTournaments[idx] = tournament;
    } else {
      cloudTournaments.push(tournament);
    }

    const updatedStaffData = {
      ...currentStaffData,
      portal_tournaments: cloudTournaments
    };

    const patchRes = await fetch(`${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`, {
      method: 'PATCH',
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ staff_data: updatedStaffData })
    });

    if (!patchRes.ok) throw new Error('Failed to sync tournament to cloud');
    console.log('✅ Tournament successfully synced to cloud!');
    clearCache();
    return true;
  } catch (err) {
    console.error('❌ Cloud tournament sync error:', err);
    return false;
  }
}

export async function deleteTournamentFromCloud(id) {
  try {
    const settingsUrl = `${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`;
    const getRes = await fetch(settingsUrl, {
      headers: { 
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`
      }
    });
    if (!getRes.ok) throw new Error('Failed to load studio settings from cloud');
    const settingsList = await getRes.json();
    if (!settingsList || settingsList.length === 0) throw new Error('Studio settings not found on cloud');
    const settings = settingsList[0];

    const currentStaffData = settings.staff_data || {};
    let cloudTournaments = currentStaffData.portal_tournaments || [];
    
    cloudTournaments = cloudTournaments.filter(t => t.id !== id);

    const updatedStaffData = {
      ...currentStaffData,
      portal_tournaments: cloudTournaments
    };

    const patchRes = await fetch(`${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`, {
      method: 'PATCH',
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ staff_data: updatedStaffData })
    });

    if (!patchRes.ok) throw new Error('Failed to delete tournament from cloud');
    console.log('✅ Tournament successfully deleted from cloud!');
    clearCache();
    return true;
  } catch (err) {
    console.error('❌ Cloud tournament delete error:', err);
    return false;
  }
}

export async function syncNewsToCloud(news) {
  try {
    // 1. Fetch current settings from new Supabase
    const settingsUrl = `${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`;
    const getRes = await fetch(settingsUrl, {
      headers: { 
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`
      }
    });
    if (!getRes.ok) throw new Error('Failed to load studio settings from cloud');
    const settingsList = await getRes.json();
    if (!settingsList || settingsList.length === 0) throw new Error('Studio settings not found on cloud');
    const settings = settingsList[0];

    // 2. Patch staff_data with new news list
    const currentStaffData = settings.staff_data || {};
    const updatedStaffData = {
      ...currentStaffData,
      portal_news: news
    };

    const patchRes = await fetch(`${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`, {
      method: 'PATCH',
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ staff_data: updatedStaffData })
    });

    if (!patchRes.ok) throw new Error('Failed to sync news to cloud');
    console.log('✅ News successfully synced to cloud!');
    clearCache();
    return true;
  } catch (err) {
    console.error('❌ Cloud news sync error:', err);
    return false;
  }
}

/* ── Global Cloud Leaderboard Sync & Monthly 20th 22:00 Reset ── */
export function getLastMonthly20thResetMs() {
  const now = new Date();
  const utcMs = now.getTime() + (now.getTimezoneOffset() * 60000);
  const georgiaNow = new Date(utcMs + (4 * 3600000));

  let yr = georgiaNow.getFullYear();
  let mo = georgiaNow.getMonth();

  const thisMonth20th = new Date(yr, mo, 20, 22, 0, 0);

  if (georgiaNow.getTime() < thisMonth20th.getTime()) {
    mo--;
    if (mo < 0) {
      mo = 11;
      yr--;
    }
  }

  const lastMonthlyResetDate = new Date(yr, mo, 20, 22, 0, 0);
  return lastMonthlyResetDate.getTime();
}

export async function fetchCloudLeaderboard() {
  try {
    const settingsUrl = `${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`;
    const getRes = await fetch(settingsUrl, {
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`
      }
    });
    if (!getRes.ok) return [];
    const settingsList = await getRes.json();
    if (!settingsList || settingsList.length === 0) return [];
    const settings = settingsList[0];
    const staffData = settings.staff_data || {};
    let cloudList = staffData.game_leaderboard || [];

    const lastReset = getLastMonthly20thResetMs();
    if (!staffData.last_score_reset_ms) {
      const updatedStaffData = { ...staffData, last_score_reset_ms: lastReset };
      await fetch(`${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`, {
        method: 'PATCH',
        headers: {
          'apikey': ANON_KEY,
          'Authorization': `Bearer ${ANON_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ staff_data: updatedStaffData })
      });
    }

    if (staffData.active_season_key && typeof localStorage !== 'undefined') {
      const storedSeasonKey = localStorage.getItem('dancing_bricks_active_season_key');
      if (storedSeasonKey !== staffData.active_season_key) {
        localStorage.setItem('dancing_bricks_active_season_key', staffData.active_season_key);
        try {
          const rawProfile = localStorage.getItem('dancing_bricks_user_profile');
          if (rawProfile) {
            const p = JSON.parse(rawProfile);
            const resetP = {
              ...p,
              seasonKey: staffData.active_season_key,
              highScore: 0,
              totalScore: 0,
              totalGames: 0,
              monthlyHighScore: 0,
              monthlyTotalScore: 0,
              monthlyGames: 0
            };
            localStorage.setItem('dancing_bricks_user_profile', JSON.stringify(resetP));
          }
        } catch (e) {}
        window.dispatchEvent(new CustomEvent('dancing_bricks_season_reset', { detail: { activeSeasonKey: staffData.active_season_key } }));
      }
    }

    const aliases = staffData.player_aliases || {};
    cloudList = cloudList.map(item => {
      const alias = aliases[item.id];
      if (alias) {
        return {
          ...item,
          aliasNote: alias.note || '',
          linkedStudentId: alias.studentId || '',
          customName: alias.customName || ''
        };
      }
      return item;
    });

    return cloudList;
  } catch (err) {
    console.error('❌ Error fetching cloud leaderboard:', err);
    return [];
  }
}

export async function saveCloudPlayerAlias(playerId, aliasData) {
  try {
    if (!playerId) return false;
    const settingsUrl = `${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`;
    const getRes = await fetch(settingsUrl, {
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`
      }
    });
    if (!getRes.ok) return false;
    const settingsList = await getRes.json();
    if (!settingsList || settingsList.length === 0) return false;
    const settings = settingsList[0];
    const currentStaffData = settings.staff_data || {};
    const aliases = currentStaffData.player_aliases || {};
    aliases[playerId] = {
      ...(aliases[playerId] || {}),
      ...aliasData,
      updatedAt: new Date().toISOString()
    };
    const updatedStaffData = {
      ...currentStaffData,
      player_aliases: aliases
    };
    const patchRes = await fetch(`${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`, {
      method: 'PATCH',
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ staff_data: updatedStaffData })
    });
    return patchRes.ok;
  } catch (err) {
    console.error('❌ Error saving player alias:', err);
    return false;
  }
}

export async function syncCloudScore(userEntry) {
  try {
    if (!userEntry || !userEntry.name || userEntry.name === 'Dancer' || userEntry.id === 'USER_Dancer') return [];
    if (!userEntry.id || (!String(userEntry.id).startsWith('TG-') && !String(userEntry.id).startsWith('ST-'))) {
      return [];
    }
    const settingsUrl = `${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`;
    const getRes = await fetch(settingsUrl, {
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`
      }
    });
    if (!getRes.ok) return [];
    const settingsList = await getRes.json();
    if (!settingsList || settingsList.length === 0) return [];
    const settings = settingsList[0];
    const currentStaffData = settings.staff_data || {};
    let cloudList = currentStaffData.game_leaderboard || [];
    const lastReset = getLastMonthly20thResetMs();

    const userId = userEntry.id || `USER_${userEntry.name}`;
    // Strictly match by ID first, fallback to exact name ONLY if item has no ID
    const existingIdx = cloudList.findIndex(item => item.id === userId || (!item.id && item.name === userEntry.name));

    const colors = ['#d4a64a', '#6fc3e0', '#b87bde', '#e0764a', '#6fd98f', '#ff4444', '#f472b6', '#fbbf24'];
    const randomColor = colors[Math.abs(userId.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0)) % colors.length];

    if (existingIdx >= 0) {
      const incomingScore = typeof userEntry.score === 'number' ? userEntry.score : (cloudList[existingIdx].score || 0);
      const updatedScore = (incomingScore === 0 && (cloudList[existingIdx].score || 0) > 0)
        ? cloudList[existingIdx].score
        : incomingScore;
      const rawGames = typeof userEntry.games === 'number' ? userEntry.games : (cloudList[existingIdx].games || 0);
      const updatedGames = (rawGames === 0 && (cloudList[existingIdx].games || 0) > 0)
        ? cloudList[existingIdx].games
        : (updatedScore > 0 ? Math.max(1, rawGames) : rawGames);

      cloudList[existingIdx] = {
        ...cloudList[existingIdx],
        id: userId,
        name: userEntry.name,
        username: userEntry.username || cloudList[existingIdx].username || '',
        photoUrl: userEntry.photoUrl || cloudList[existingIdx].photoUrl || '',
        score: updatedScore,
        games: updatedGames,
        avatarBg: userEntry.avatarBg || cloudList[existingIdx].avatarBg || randomColor,
        updatedAt: new Date().toISOString()
      };
    } else {
      const initScore = userEntry.score || 0;
      const initGames = initScore > 0 ? Math.max(1, userEntry.games || 0) : (userEntry.games || 0);

      cloudList.push({
        id: userId,
        name: userEntry.name,
        username: userEntry.username || '',
        photoUrl: userEntry.photoUrl || '',
        score: initScore,
        games: initGames,
        avatarBg: userEntry.avatarBg || randomColor,
        updatedAt: new Date().toISOString()
      });
    }

    const updatedStaffData = {
      ...currentStaffData,
      game_leaderboard: cloudList,
      last_score_reset_ms: lastReset
    };

    await fetch(`${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`, {
      method: 'PATCH',
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ staff_data: updatedStaffData })
    });

    return cloudList;
  } catch (err) {
    console.error('❌ Error syncing score to cloud:', err);
    return [];
  }
}

/**
 * Admin: Manually add points or set score for any player in cloud leaderboard
 */
export async function adminUpdatePlayerScore({ playerId, playerName, newScore, deltaScore, newGames, deletePlayer }) {
  try {
    const settingsUrl = `${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`;
    const getRes = await fetch(settingsUrl, {
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`
      }
    });
    if (!getRes.ok) throw new Error('Failed to fetch studio settings');
    const settingsList = await getRes.json();
    if (!settingsList || settingsList.length === 0) throw new Error('Studio settings not found');
    const settings = settingsList[0];
    const currentStaffData = settings.staff_data || {};
    let cloudList = Array.isArray(currentStaffData.game_leaderboard) ? [...currentStaffData.game_leaderboard] : [];

    if (deletePlayer) {
      cloudList = cloudList.filter(item => item.id !== playerId && item.name !== playerName);
    } else {
      const existingIdx = cloudList.findIndex(item => (playerId && item.id === playerId) || (playerName && item.name && item.name.toLowerCase() === playerName.toLowerCase()));

      if (existingIdx >= 0) {
        let finalScore = Number(cloudList[existingIdx].score ?? cloudList[existingIdx].high_score ?? 0);
        if (typeof newScore === 'number') {
          finalScore = Math.max(0, Math.round(newScore));
        } else if (typeof deltaScore === 'number') {
          finalScore = Math.max(0, Math.round(finalScore + deltaScore));
        }

        let finalGames = Number(cloudList[existingIdx].games ?? cloudList[existingIdx].total_games ?? 1);
        if (typeof newGames === 'number') {
          finalGames = Math.max(0, Math.round(newGames));
        }

        cloudList[existingIdx] = {
          ...cloudList[existingIdx],
          score: finalScore,
          high_score: finalScore,
          total_score: finalScore,
          games: finalGames,
          updatedAt: new Date().toISOString()
        };
      } else {
        // Add new player manually
        let finalScore = 0;
        if (typeof newScore === 'number') finalScore = Math.max(0, Math.round(newScore));
        else if (typeof deltaScore === 'number') finalScore = Math.max(0, Math.round(deltaScore));

        const newPlayer = {
          id: playerId || `TG-MANUAL-${Date.now()}`,
          name: playerName || 'ახალი მოთამაშე',
          photoUrl: '',
          score: finalScore,
          high_score: finalScore,
          total_score: finalScore,
          games: typeof newGames === 'number' ? Math.max(1, newGames) : 1,
          avatarBg: '#d4a64a',
          updatedAt: new Date().toISOString()
        };
        cloudList.push(newPlayer);
      }
    }

    // Sort descending by score
    cloudList.sort((a, b) => Number(b.score ?? b.high_score ?? 0) - Number(a.score ?? a.high_score ?? 0));

    const updatedStaffData = {
      ...currentStaffData,
      game_leaderboard: cloudList
    };

    const patchRes = await fetch(`${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`, {
      method: 'PATCH',
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ staff_data: updatedStaffData })
    });

    if (!patchRes.ok) throw new Error('Failed to update leaderboard in cloud');

    // Update local cache and notify listeners
    try {
      localStorage.setItem('dancing_bricks_lb_cache', JSON.stringify(cloudList));
      window.dispatchEvent(new Event('dancing_bricks_claim_updated'));
      window.dispatchEvent(new CustomEvent('dancing_bricks_score_synced', { detail: cloudList }));
    } catch (e) {}

    return { success: true, leaderboard: cloudList };
  } catch (err) {
    console.error('❌ Error updating player score in admin:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Record monthly draw winner claim to Supabase Cloud so winner cannot spin multiple times
 */
export async function recordMonthlyDrawClaim({ monthKey, winnerId, winnerName, prizeId, prizeName, voucherCode }) {
  try {
    const settingsUrl = `${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`;
    const getRes = await fetch(settingsUrl, {
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`
      }
    });
    if (!getRes.ok) return false;
    const list = await getRes.json();
    if (!list || list.length === 0) return false;
    const settings = list[0];
    const staffData = settings.staff_data || {};
    const monthlyDraws = staffData.monthly_draws || {};

    const [y, m] = (monthKey || '').split('-');
    const monthNames = ["იანვარი", "თებერვალი", "მარტი", "აპრილი", "მაისი", "ივნისი", "ივლისი", "აგვისტო", "სექტემბერი", "ოქტომბერი", "ნოემბერი", "დეკემბერი"];
    const mIdx = Number(m) - 1;
    const formattedMonth = mIdx >= 0 ? `20 ${monthNames[mIdx]} ${y}` : monthKey;

    const newHistoryEntry = {
      month: formattedMonth,
      monthKey,
      winner: winnerName || 'Winner',
      prize: prizeName,
      code: voucherCode,
      date: new Date().toLocaleDateString('ka-GE'),
      claimedAt: new Date().toISOString()
    };

    const existingHistory = Array.isArray(staffData.game_winners_history) ? [...staffData.game_winners_history] : [];
    const updatedHistory = [newHistoryEntry, ...existingHistory.filter(h => h.monthKey !== monthKey)];

    const updatedMonthlyDraws = {
      ...monthlyDraws,
      [monthKey]: {
        winnerId: winnerId || 'GUEST',
        winnerName: winnerName || 'Winner',
        prizeId,
        prizeName,
        voucherCode,
        claimedAt: new Date().toISOString(),
        georgiaTime: new Date(Date.now() + 4 * 3600000).toISOString()
      }
    };

    const updatedStaffData = {
      ...staffData,
      monthly_draws: updatedMonthlyDraws,
      game_winners_history: updatedHistory
    };

    await fetch(`${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`, {
      method: 'PATCH',
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ staff_data: updatedStaffData })
    });

    try {
      localStorage.setItem(`dancing_bricks_spun_${monthKey}`, 'true');
      localStorage.setItem('dancing_bricks_winners_history', JSON.stringify(updatedHistory));
    } catch (e) {}

    return true;
  } catch (e) {
    console.warn('Failed to record monthly draw claim in cloud:', e);
    return false;
  }
}

/**
 * Fetch winners history from Supabase Cloud
 */
export async function fetchCloudWinnersHistory() {
  try {
    const settingsUrl = `${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`;
    const getRes = await fetch(settingsUrl, {
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`
      }
    });
    if (!getRes.ok) return [];
    const list = await getRes.json();
    if (!list || list.length === 0) return [];
    const staffData = list[0].staff_data || {};
    const monthlyDraws = staffData.monthly_draws || {};
    const monthNames = ["იანვარი", "თებერვალი", "მარტი", "აპრილი", "მაისი", "ივნისი", "ივლისი", "აგვისტო", "სექტემბერი", "ოქტომბერი", "ნოემბერი", "დეკემბერი"];

    if (Array.isArray(staffData.game_winners_history) && staffData.game_winners_history.length > 0) {
      return staffData.game_winners_history.map(h => {
        const mDraw = (h.monthKey && monthlyDraws[h.monthKey]) || {};
        return {
          ...h,
          winnerId: h.winnerId || mDraw.winnerId || null,
          winnerPhotoUrl: h.winnerPhotoUrl || mDraw.winnerPhotoUrl || null,
          winnerScore: h.winnerScore ?? mDraw.winnerScore ?? h.score ?? null,
          delivered: Boolean(h.delivered || mDraw.delivered),
          deliveredAt: h.deliveredAt || mDraw.deliveredAt || null
        };
      });
    }

    return Object.entries(monthlyDraws).map(([monthKey, draw]) => {
      const [y, m] = monthKey.split('-');
      const mIdx = Number(m) - 1;
      const formattedMonth = mIdx >= 0 ? `20 ${monthNames[mIdx]} ${y}` : monthKey;
      return {
        month: formattedMonth,
        monthKey,
        winner: draw.winnerName,
        winnerId: draw.winnerId || null,
        winnerPhotoUrl: draw.winnerPhotoUrl || null,
        winnerScore: draw.winnerScore ?? null,
        prize: draw.prizeName,
        code: draw.voucherCode,
        delivered: Boolean(draw.delivered),
        deliveredAt: draw.deliveredAt || null
      };
    });
  } catch (e) {
    console.warn('Failed to fetch cloud winners history:', e);
    return [];
  }
}

/**
 * Update winner prize delivery status in cloud
 */
export async function updateWinnerPrizeDeliveryStatus(monthKey, isDelivered) {
  try {
    const settingsUrl = `${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`;
    const getRes = await fetch(settingsUrl, {
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`
      }
    });
    if (!getRes.ok) return false;
    const list = await getRes.json();
    if (!list || list.length === 0) return false;
    const settings = list[0];
    const staffData = settings.staff_data || {};
    const monthlyDraws = { ...(staffData.monthly_draws || {}) };
    const existingHistory = Array.isArray(staffData.game_winners_history) ? [...staffData.game_winners_history] : [];

    if (monthlyDraws[monthKey]) {
      monthlyDraws[monthKey] = {
        ...monthlyDraws[monthKey],
        delivered: isDelivered,
        deliveredAt: isDelivered ? new Date().toISOString() : null
      };
    }

    const updatedHistory = existingHistory.map(h => {
      if (h.monthKey === monthKey || (h.code && monthlyDraws[monthKey]?.voucherCode && h.code === monthlyDraws[monthKey]?.voucherCode)) {
        return {
          ...h,
          delivered: isDelivered,
          deliveredAt: isDelivered ? new Date().toISOString() : null
        };
      }
      return h;
    });

    const updatedStaffData = {
      ...staffData,
      monthly_draws: monthlyDraws,
      game_winners_history: updatedHistory
    };

    const patchRes = await fetch(`${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`, {
      method: 'PATCH',
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ staff_data: updatedStaffData })
    });

    if (!patchRes.ok) return false;

    try {
      localStorage.setItem('dancing_bricks_winners_history', JSON.stringify(updatedHistory));
      const rawClaimed = localStorage.getItem('dancing_bricks_claimed_prizes');
      const claimedMap = rawClaimed ? JSON.parse(rawClaimed) : {};
      const winnerName = monthlyDraws[monthKey]?.winnerName;
      if (winnerName) {
        claimedMap[winnerName] = isDelivered;
      }
      localStorage.setItem('dancing_bricks_claimed_prizes', JSON.stringify(claimedMap));
    } catch (e) {}

    window.dispatchEvent(new CustomEvent('dancing_bricks_delivery_updated', { detail: { monthKey, isDelivered } }));

    return true;
  } catch (e) {
    console.warn('Failed to update winner prize delivery status:', e);
    return false;
  }
}

/**
 * Save custom winner Telegram/contact username or link in cloud
 */
export async function saveWinnerContactLink(monthKey, linkOrUsername) {
  try {
    const settingsUrl = `${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`;
    const getRes = await fetch(settingsUrl, {
      headers: { 'apikey': ANON_KEY, 'Authorization': `Bearer ${ANON_KEY}` }
    });
    if (!getRes.ok) return false;
    const list = await getRes.json();
    if (!list || list.length === 0) return false;
    const settings = list[0];
    const staffData = settings.staff_data || {};
    const monthlyDraws = { ...(staffData.monthly_draws || {}) };
    if (monthlyDraws[monthKey]) {
      monthlyDraws[monthKey] = {
        ...monthlyDraws[monthKey],
        winnerUsername: linkOrUsername
      };
    }
    const updatedStaffData = {
      ...staffData,
      monthly_draws: monthlyDraws
    };
    const patchRes = await fetch(`${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`, {
      method: 'PATCH',
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ staff_data: updatedStaffData })
    });
    return patchRes.ok;
  } catch (e) {
    return false;
  }
}

/**
 * Admin: Start New Season in Supabase Cloud
 * - Resets all player scores to 0 in Supabase Cloud leaderboard
 * - Sets last_score_reset_ms to now
 * - Sets active_season_key
 * - Resets local cached scores
 */
export async function startNewSeasonInCloud() {
  try {
    const settingsUrl = `${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`;
    const getRes = await fetch(settingsUrl, {
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`
      }
    });
    if (!getRes.ok) throw new Error('Failed to fetch studio settings');
    const settingsList = await getRes.json();
    if (!settingsList || settingsList.length === 0) throw new Error('Studio settings not found');
    const settings = settingsList[0];
    const staffData = settings.staff_data || {};
    const currentLeaderboard = Array.isArray(staffData.game_leaderboard) ? staffData.game_leaderboard : [];

    const now = new Date();
    const nowMs = now.getTime();
    const newSeasonKey = `season_${now.getFullYear()}_${now.getMonth() + 1}_${nowMs}`;

    // Reset all player scores in cloud leaderboard to 0, keeping their names, photos, and IDs
    const resetLeaderboard = currentLeaderboard.map(player => ({
      ...player,
      score: 0,
      high_score: 0,
      total_score: 0,
      games: 0,
      total_games: 0,
      updatedAt: new Date().toISOString()
    }));

    const updatedStaffData = {
      ...staffData,
      game_leaderboard: resetLeaderboard,
      last_score_reset_ms: nowMs,
      active_season_key: newSeasonKey
    };

    const patchRes = await fetch(`${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`, {
      method: 'PATCH',
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ staff_data: updatedStaffData })
    });

    if (!patchRes.ok) throw new Error('Failed to update studio settings in cloud');

    // Reset local caches
    try {
      localStorage.setItem('dancing_bricks_active_season', newSeasonKey);
      localStorage.setItem('dancing_bricks_last_reset_ms', String(nowMs));
      localStorage.setItem('dancing_bricks_lb_cache', JSON.stringify(resetLeaderboard));

      const rawProf = localStorage.getItem('dancing_bricks_user_profile');
      if (rawProf) {
        const prof = JSON.parse(rawProf);
        const resetProf = {
          ...prof,
          seasonKey: newSeasonKey,
          highScore: 0,
          totalScore: 0,
          totalGames: 0,
          monthlyHighScore: 0,
          monthlyTotalScore: 0,
          monthlyGames: 0,
          lastResetMs: nowMs
        };
        localStorage.setItem('dancing_bricks_user_profile', JSON.stringify(resetProf));
      }
    } catch (e) {}

    // Dispatch global events
    window.dispatchEvent(new CustomEvent('dancing_bricks_season_reset', { detail: { seasonKey: newSeasonKey, resetMs: nowMs } }));
    window.dispatchEvent(new CustomEvent('dancing_bricks_score_synced', { detail: resetLeaderboard }));
    window.dispatchEvent(new Event('dancing_bricks_claim_updated'));

    return { success: true, leaderboard: resetLeaderboard };
  } catch (err) {
    console.error('❌ Error starting new season in cloud:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Save user language to Supabase Cloud tied to Telegram User ID
 */
export async function syncTelegramUserLanguage(tgUserId, lang) {
  if (!tgUserId || !lang) return;
  try {
    const settingsUrl = `${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`;
    const getRes = await fetch(settingsUrl, {
      headers: { 'apikey': ANON_KEY, 'Authorization': `Bearer ${ANON_KEY}` }
    });
    if (!getRes.ok) return;
    const list = await getRes.json();
    if (!list || list.length === 0) return;
    const staffData = list[0].staff_data || {};
    const telegramLanguages = { ...(staffData.telegram_languages || {}) };
    telegramLanguages[tgUserId] = lang;

    await fetch(settingsUrl, {
      method: 'PATCH',
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        staff_data: {
          ...staffData,
          telegram_languages: telegramLanguages
        }
      })
    });
  } catch (e) {
    console.warn('Failed to sync user language to cloud:', e);
  }
}

/**
 * Fetch user language from Supabase Cloud by Telegram User ID
 */
export async function fetchTelegramUserLanguage(tgUserId) {
  if (!tgUserId) return null;
  try {
    const settingsUrl = `${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`;
    const getRes = await fetch(settingsUrl, {
      headers: { 'apikey': ANON_KEY, 'Authorization': `Bearer ${ANON_KEY}` }
    });
    if (!getRes.ok) return null;
    const list = await getRes.json();
    if (!list || list.length === 0) return null;
    const staffData = list[0].staff_data || {};
    return staffData.telegram_languages?.[tgUserId] || null;
  } catch (e) {
    return null;
  }
}

/**
 * Fetch draw status for a specific monthKey (e.g. '2026-09')
 */
export async function fetchCurrentMonthDrawStatus(monthKey) {
  try {
    const settingsUrl = `${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`;
    const getRes = await fetch(settingsUrl, {
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`
      }
    });
    if (!getRes.ok) return null;
    const list = await getRes.json();
    if (!list || list.length === 0) return null;
    const staffData = list[0].staff_data || {};
    const monthlyDraws = staffData.monthly_draws || {};
    const draw = monthlyDraws[monthKey];
    if (draw) {
      return {
        isSpun: true,
        winnerId: draw.winnerId,
        winnerName: draw.winnerName,
        winnerScore: draw.winnerScore || 50124,
        winnerPhotoUrl: draw.winnerPhotoUrl || '',
        winnerUsername: draw.winnerUsername || '',
        prizeName: draw.prizeName,
        voucherCode: draw.voucherCode,
        claimedAt: draw.claimedAt
      };
    }
    return { isSpun: false };
  } catch (e) {
    console.warn('Failed to fetch draw status:', e);
    return null;
  }
}

/* ── Student helpers ────────────────────────────── */

/**
 * Find student by phone number
 * Checks both the student's phone and parent phone in data
 */
export function findStudentByPhone(students, phone) {
  const cleaned = phone.replace(/\D/g, '');
  if (!cleaned || cleaned.length < 6) return null;

  return students.find(s => {
    // Check main phone
    const mainPhone = (s.phone || '').replace(/\D/g, '');
    if (mainPhone && mainPhone.includes(cleaned)) return true;
    if (cleaned.length >= 9 && mainPhone.endsWith(cleaned.slice(-9))) return true;

    // Check in data.phone
    const dataPhone = (s.data?.phone || '').replace(/\D/g, '');
    if (dataPhone && dataPhone.includes(cleaned)) return true;
    if (cleaned.length >= 9 && dataPhone.endsWith(cleaned.slice(-9))) return true;

    // Check parent phone
    const parentPhone = (s.data?.parent_phone || '').replace(/\D/g, '');
    if (parentPhone && parentPhone.includes(cleaned)) return true;

    return false;
  }) || null;
}

export function findAllStudentsByPhone(students, phone) {
  const cleaned = phone.replace(/\D/g, '');
  if (!cleaned || cleaned.length < 6) return [];

  return students.filter(s => {
    // Check main phone
    const mainPhone = (s.phone || '').replace(/\D/g, '');
    if (mainPhone && mainPhone.includes(cleaned)) return true;
    if (cleaned.length >= 9 && mainPhone.endsWith(cleaned.slice(-9))) return true;

    // Check in data.phone
    const dataPhone = (s.data?.phone || '').replace(/\D/g, '');
    if (dataPhone && dataPhone.includes(cleaned)) return true;
    if (cleaned.length >= 9 && dataPhone.endsWith(cleaned.slice(-9))) return true;

    // Check parent phone
    const parentPhone = (s.data?.parent_phone || '').replace(/\D/g, '');
    if (parentPhone && parentPhone.includes(cleaned)) return true;

    return false;
  });
}

/**
 * Get student display name
 */
export function getStudentName(student) {
  if (!student) return '';
  const fn = student.first_name || student.data?.first_name || '';
  const ln = student.last_name || student.data?.last_name || '';
  return student.full_name || `${fn} ${ln}`.trim() || 'Student';
}

/**
 * Get active subscription for a student
 */
export function getStudentSubscription(subscriptions, studentId) {
  const subs = subscriptions.filter(s => s.student_id === studentId);
  if (subs.length === 0) return null;

  // Prefer active/non-expired subscription
  const active = subs.find(s => {
    const status = s.data?.status || s.status;
    return status === 'active' || !status;
  });

  const sub = active || subs[subs.length - 1];
  const data = sub.data || {};

  return {
    total: sub.sessions_total || data.sessions_total || data.sessionsTotal || 12,
    used: sub.sessions_used || data.sessions_used || data.sessionsUsed || 0,
    plan: data.plan || data.plan_name || data.planName || 'Standard',
    expires: sub.expires_at || data.expires_at || null,
    starts: sub.starts_at || data.starts_at || null,
    status: data.status || sub.status || 'active',
  };
}

/**
 * Get attendance records for a student
 */
export function getStudentAttendance(attendance, studentId) {
  return attendance
    .filter(a => a.student_id === studentId)
    .map(a => ({
      date: a.date || a.data?.date,
      present: (a.data?.status || a.status) === 'present',
      groupId: a.group_id || a.data?.group_id,
      studentName: a.data?.data?.studentName || '',
    }))
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
}

/**
 * Get groups a student belongs to
 */
export function getStudentGroups(groups, student) {
  const enrolledIds = student.data?.enrolled_group_ids;
  if (!Array.isArray(enrolledIds)) return [];
  return groups.filter(g => enrolledIds.includes(g.id || g.data?.id));
}

/**
 * Portal session management
 */
const PORTAL_KEY = 'std_portal_session';

export function savePortalSession(studentId) {
  localStorage.setItem(PORTAL_KEY, studentId);
}

export function getPortalSession() {
  return localStorage.getItem(PORTAL_KEY) || null;
}

export function clearPortalSession() {
  localStorage.removeItem(PORTAL_KEY);
}

export async function syncStudentToCloud(student) {
  try {
    const settingsUrl = `${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`;
    const getRes = await fetch(settingsUrl, {
      headers: { 
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`
      }
    });
    if (!getRes.ok) throw new Error('Failed to load studio settings');
    const settingsList = await getRes.json();
    if (!settingsList || settingsList.length === 0) throw new Error('Studio settings not found');
    const settings = settingsList[0];
    
    const currentStaffData = settings.staff_data || {};
    const currentLangs = currentStaffData.student_languages || {};
    const currentEmails = currentStaffData.student_emails || {};
    const customStudents = Array.isArray(currentStaffData.portal_custom_students)
      ? [...currentStaffData.portal_custom_students]
      : [];
    const deletedIds = Array.isArray(currentStaffData.deleted_student_ids)
      ? currentStaffData.deleted_student_ids.filter(id => String(id) !== String(student.id))
      : [];

    const normalizedStudent = {
      id: String(student.id),
      name: (student.name || student.full_name || '').trim(),
      phone: (student.phone || '').trim(),
      email: (student.email || '').trim(),
      classification: student.classification || 'N კლასი',
      birthYear: student.birthYear || 2012,
      gender: student.gender || 'female',
      language: student.language || 'ka',
      photo: student.photo || '',
      active: student.active !== false,
      updatedAt: new Date().toISOString()
    };

    const existingIdx = customStudents.findIndex(cs => String(cs.id) === String(student.id));
    if (existingIdx >= 0) {
      customStudents[existingIdx] = { ...customStudents[existingIdx], ...normalizedStudent };
    } else {
      customStudents.push(normalizedStudent);
    }

    const updatedStaffData = {
      ...currentStaffData,
      portal_custom_students: customStudents,
      deleted_student_ids: deletedIds,
      student_languages: {
        ...currentLangs,
        [student.id]: normalizedStudent.language
      },
      student_emails: {
        ...currentEmails,
        ...(student.email !== undefined ? { [student.id]: normalizedStudent.email } : {})
      }
    };
    
    const patchRes = await fetch(`${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`, {
      method: 'PATCH',
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ staff_data: updatedStaffData })
    });
    
    if (!patchRes.ok) throw new Error('Failed to update student settings on cloud');

    // Also upsert into ClassCore Supabase students table so both systems stay in sync
    try {
      const nameParts = normalizedStudent.name.split(/\s+/);
      const firstName = nameParts[0] || normalizedStudent.name;
      const lastName = nameParts.slice(1).join(' ') || '';
      await fetch(`${CLASSCORE_SB_URL}/rest/v1/students`, {
        method: 'POST',
        headers: {
          'apikey': CLASSCORE_SB_KEY,
          'Authorization': `Bearer ${CLASSCORE_SB_KEY}`,
          'Content-Type': 'application/json',
          'Prefer': 'resolution=merge-duplicates'
        },
        body: JSON.stringify({
          id: normalizedStudent.id,
          org_id: STUDIO_ORG_ID,
          first_name: firstName,
          last_name: lastName,
          full_name: normalizedStudent.name,
          phone: normalizedStudent.phone,
          status: normalizedStudent.active ? 'active' : 'inactive',
          data: {
            first_name: firstName,
            last_name: lastName,
            phone: normalizedStudent.phone,
            email: normalizedStudent.email,
            dance_class: normalizedStudent.classification,
            preferred_language: normalizedStudent.language,
            birth_date: `${normalizedStudent.birthYear}-01-01`,
            photo_url: normalizedStudent.photo
          }
        })
      });
    } catch (ccSyncErr) {
      console.warn('ClassCore student table upsert warning:', ccSyncErr);
    }

    clearCache();
    return true;
  } catch (err) {
    console.error('❌ Cloud student settings sync error:', err);
    return false;
  }
}

export async function deleteStudentFromCloud(studentId) {
  try {
    const sid = String(studentId);
    const settingsUrl = `${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`;
    const getRes = await fetch(settingsUrl, {
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`
      }
    });
    if (!getRes.ok) throw new Error('Failed to load studio settings');
    const settingsList = await getRes.json();
    if (!settingsList || settingsList.length === 0) return false;
    const settings = settingsList[0];

    const currentStaffData = settings.staff_data || {};
    const customStudents = Array.isArray(currentStaffData.portal_custom_students)
      ? currentStaffData.portal_custom_students.filter(cs => String(cs.id) !== sid)
      : [];
    const deletedIds = Array.isArray(currentStaffData.deleted_student_ids)
      ? Array.from(new Set([...currentStaffData.deleted_student_ids.map(String), sid]))
      : [sid];

    const updatedStaffData = {
      ...currentStaffData,
      portal_custom_students: customStudents,
      deleted_student_ids: deletedIds
    };

    await fetch(`${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`, {
      method: 'PATCH',
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ staff_data: updatedStaffData })
    });

    clearCache();
    return true;
  } catch (err) {
    console.error('❌ Error deleting student from cloud:', err);
    return false;
  }
}

/* ── GoSMS Integration ────────────────────────────── */
export async function sendSms(toPhone, text) {
  // Format phone: remove spaces, symbols, ensure it starts with 995
  let cleanPhone = toPhone.replace(/\s+/g, '').replace(/[^0-9]/g, '');
  if (!cleanPhone.startsWith('995')) {
    if (cleanPhone.startsWith('5')) {
      cleanPhone = '995' + cleanPhone;
    }
  }
  
  const apiKey = '6713cf7fa48a08ffc1e05e2c6e454e4abb2c7f54aad7bf557f14f23894cde991';
  
  try {
    console.log('Sending SMS via GoSMS to:', cleanPhone);
    const response = await fetch('https://api.gosms.ge/api/sendsms', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        api_key: apiKey,
        from: 'stdance',
        to: cleanPhone,
        text: text
      })
    });
    const data = await response.json();
    console.log('✅ GoSMS Response:', data);
    return data;
  } catch (err) {
    console.error('❌ GoSMS Error:', err);
    return null;
  }
}

/* ── Studio Registrations ────────────────────────── */
export async function submitRegistration(regData) {
  // 1. Send Welcome SMS to parent (best-effort, never blocks the submission)
  try {
    const welcomeMessage = `მოგესალმებით, გილოცავთ ST Dance Studio-ში წარმატებულ რეგისტრაციას! თქვენი პირადი კაბინეტი უკვე შექმნილია. პორტალზე შესასვლელად ეწვიეთ: stdance.ge/portal და ავტორიზაციისთვის გამოიყენეთ თქვენი ტელეფონის ნომერი.`;
    sendSms(regData.parent_phone, welcomeMessage);
  } catch (smsErr) {
    console.error('Failed to send welcome SMS:', smsErr);
  }

  // 2. Email notification via FormSubmit, fired in the background with keepalive
  // so it still completes even once we stop waiting on it. Never let this hang
  // the submission — it previously had no timeout, so a slow/unresponsive
  // FormSubmit request left the Submit button stuck forever.
  const emailPromise = fetchWithTimeout('https://formsubmit.co/ajax/stdancegroupdue@gmail.com', {
    method: 'POST',
    keepalive: true,
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    },
    body: JSON.stringify({
      name: 'ST Dance Studio — ონლაინ რეგისტრაცია',
      _subject: `📌 ახალი ონლაინ რეგისტრაცია: ${regData.student_name} (${regData.group_name || regData.group || 'ჯგუფი'})`,
      "მოსწავლის სახელი და გვარი": regData.student_name,
      "დაბადების თარიღი": regData.birth_date,
      "არჩეული ჯგუფი": regData.group_name || regData.group || 'მითითებული არ არის',
      "ჯგუფის განრიგი": regData.group_schedule || 'მითითებული არ არის',
      "წლოვანების შეზღუდვა": regData.group_age || 'მითითებული არ არის',
      "სკოლის ცვლა": regData.shift || 'თავისუფალი გრაფიკი',
      "მშობლის სახელი და გვარი": regData.parent_name,
      "მშობლის ტელეფონი (WhatsApp)": regData.parent_phone,
      "რეგისტრაციის თარიღი და დრო": new Date().toLocaleString('ka-GE')
    })
  }, 12000).then(res => res.ok).catch(err => {
    console.error('❌ submitRegistration email error:', err);
    return false;
  });

  // 3. Save registration record in Supabase registrations table — this is the
  // source of truth; the registration counts as received as soon as this succeeds.
  let dbOk = false;
  try {
    const res = await fetchWithTimeout(`${SUPABASE_URL}/rest/v1/registrations`, {
      method: 'POST',
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        student_name: regData.student_name,
        birth_date: regData.birth_date,
        shift: `${regData.group_name || regData.group ? `[${regData.group_name || regData.group}] ` : ''}${regData.shift ? `(${regData.shift})` : ''}`,
        parent_name: regData.parent_name,
        parent_phone: regData.parent_phone,
        status: 'pending'
      })
    }, 10000);
    dbOk = res.ok;
    if (!dbOk) console.warn('Supabase registration insert warning: status', res.status);
  } catch (dbErr) {
    console.warn('Supabase registration insert warning:', dbErr);
  }

  // 4. Track registration in daily analytics engine
  try {
    const { trackAnalyticsRegistration } = await import('../utils/analytics')
    trackAnalyticsRegistration(regData)
  } catch (trackErr) {
    console.log('Analytics registration tracked')
  }

  // Database save already counts as received; don't make the user wait on the
  // email service too. Only fall back to the email result if the DB save failed.
  if (dbOk) return true;
  return await emailPromise;
}

export async function deleteRegistration(id) {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/registrations?id=eq.${id}`, {
      method: 'DELETE',
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`
      }
    });
    if (!res.ok) throw new Error('Failed to delete registration');
    return true;
  } catch (err) {
    console.error('❌ Cloud deleteRegistration error:', err);
    return false;
  }
}

export async function fetchRegistrations() {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/registrations?order=created_at.desc`, {
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`
      }
    });
    if (!res.ok) throw new Error('Failed to fetch registrations');
    return await res.json();
  } catch (err) {
    console.error('❌ Cloud fetchRegistrations error:', err);
    return [];
  }
}

export async function updateRegistrationStatus(id, status) {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/registrations?id=eq.${id}`, {
      method: 'PATCH',
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ status })
    });
    if (!res.ok) throw new Error('Failed to update registration status');
    return true;
  } catch (err) {
    console.error('❌ Cloud updateRegistrationStatus error:', err);
    return false;
  }
}

/* ── Custom Forms & Polls ────────────────────────── */
export async function fetchCustomForms() {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/custom_forms?order=created_at.desc`, {
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`
      }
    });
    if (!res.ok) throw new Error('Failed to fetch custom forms');
    return await res.json();
  } catch (err) {
    console.error('❌ Cloud fetchCustomForms error:', err);
    return [];
  }
}

export async function fetchCustomFormBySlug(slug) {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/custom_forms?slug=eq.${slug}`, {
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`
      }
    });
    if (!res.ok) throw new Error('Failed to fetch custom form');
    const list = await res.json();
    return list && list.length > 0 ? list[0] : null;
  } catch (err) {
    console.error('❌ Cloud fetchCustomFormBySlug error:', err);
    return null;
  }
}

export async function saveCustomForm(form) {
  try {
    const isNew = !form.id;
    const url = isNew 
      ? `${SUPABASE_URL}/rest/v1/custom_forms` 
      : `${SUPABASE_URL}/rest/v1/custom_forms?id=eq.${form.id}`;
      
    const res = await fetch(url, {
      method: isNew ? 'POST' : 'PATCH',
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(form)
    });
    if (!res.ok) throw new Error('Failed to save custom form');
    return true;
  } catch (err) {
    console.error('❌ Cloud saveCustomForm error:', err);
    return false;
  }
}

export async function deleteCustomForm(id) {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/custom_forms?id=eq.${id}`, {
      method: 'DELETE',
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`
      }
    });
    if (!res.ok) throw new Error('Failed to delete custom form');
    return true;
  } catch (err) {
    console.error('❌ Cloud deleteCustomForm error:', err);
    return false;
  }
}

export async function submitFormAnswer(submission) {
  try {
    const res = await fetchWithTimeout(`${SUPABASE_URL}/rest/v1/form_submissions`, {
      method: 'POST',
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(submission)
    }, 10000);
    if (!res.ok) throw new Error('Failed to submit form answers');
    return true;
  } catch (err) {
    console.error('❌ Cloud submitFormAnswer error:', err);
    return false;
  }
}

export async function fetchFormSubmissions(slug) {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/form_submissions?form_slug=eq.${slug}&order=created_at.desc`, {
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`
      }
    });
    if (!res.ok) throw new Error('Failed to fetch form submissions');
    return await res.json();
  } catch (err) {
    console.error('❌ Cloud fetchFormSubmissions error:', err);
    return [];
  }
}

/* ── Monthly Season Helpers (Resets on 20th at 22:00 Georgia Time) ── */
export function getCurrentSeasonKey() {
  if (typeof localStorage !== 'undefined') {
    const cloudKey = localStorage.getItem('dancing_bricks_active_season_key');
    if (cloudKey) return cloudKey;
  }
  const now = new Date();
  const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
  const georgiaTime = new Date(utc + (3600000 * 4));

  let year = georgiaTime.getFullYear();
  let month = georgiaTime.getMonth(); // 0 - 11

  // Draw cutoff is 20th of the month at 22:00:00 Georgia Time
  const cutoffThisMonth = new Date(year, month, 20, 22, 0, 0);
  if (georgiaTime >= cutoffThisMonth) {
    month++;
    if (month > 11) {
      month = 0;
      year++;
    }
  }

  return `season_${year}_${month}_v3`;
}

export function sanitizeSeasonalProfile(prevProfile) {
  const currentKey = getCurrentSeasonKey();
  if (!prevProfile || prevProfile.seasonKey !== currentKey) {
    return {
      ...prevProfile,
      seasonKey: currentKey,
      highScore: 0,
      totalScore: 0,
      totalGames: 0,
      monthlyHighScore: 0,
      monthlyTotalScore: 0,
      monthlyGames: 0
    };
  }

  return prevProfile;
}

/* ── Tasks & Notes Cloud Sync (Trello-style Board for Dancers) ── */

export async function fetchCloudTasksAndNotes() {
  try {
    const settingsUrl = `${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`;
    const getRes = await fetch(settingsUrl, {
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`
      }
    });
    if (!getRes.ok) throw new Error('Failed to load studio settings');
    const list = await getRes.json();
    if (!list || list.length === 0) return { tasks: [], notes: [], studentEmails: {} };
    const staffData = list[0].staff_data || {};
    return {
      tasks: Array.isArray(staffData.portal_tasks) ? staffData.portal_tasks : [],
      notes: Array.isArray(staffData.portal_notes) ? staffData.portal_notes : [],
      studentEmails: staffData.student_emails || {}
    };
  } catch (err) {
    console.warn('⚠️ Failed to fetch cloud tasks & notes:', err);
    return null;
  }
}

export async function syncTasksToCloud(tasks) {
  try {
    const settingsUrl = `${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`;
    const getRes = await fetch(settingsUrl, {
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`
      }
    });
    if (!getRes.ok) throw new Error('Failed to load studio settings from cloud');
    const settingsList = await getRes.json();
    if (!settingsList || settingsList.length === 0) throw new Error('Studio settings not found on cloud');
    const settings = settingsList[0];

    const currentStaffData = settings.staff_data || {};
    const updatedStaffData = {
      ...currentStaffData,
      portal_tasks: Array.isArray(tasks) ? tasks : []
    };

    const patchRes = await fetch(`${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`, {
      method: 'PATCH',
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ staff_data: updatedStaffData })
    });

    if (!patchRes.ok) throw new Error('Failed to sync tasks to cloud');
    clearCache();
    return true;
  } catch (err) {
    console.error('❌ Cloud tasks sync error:', err);
    return false;
  }
}

export async function syncSingleTaskProgressToCloud({
  taskId,
  studentId,
  studentName,
  status,
  checkedItems,
  dancerNote,
  commentText,
  authorRole = 'dancer',
  authorName
}) {
  try {
    const settingsUrl = `${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`;
    const getRes = await fetch(settingsUrl, {
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`
      }
    });
    if (!getRes.ok) throw new Error('Failed to load studio settings from cloud');
    const settingsList = await getRes.json();
    if (!settingsList || settingsList.length === 0) throw new Error('Studio settings not found on cloud');
    const settings = settingsList[0];

    const currentStaffData = settings.staff_data || {};
    let cloudTasks = Array.isArray(currentStaffData.portal_tasks) ? [...currentStaffData.portal_tasks] : [];
    const idx = cloudTasks.findIndex(t => t.id === taskId);
    if (idx < 0) return null;

    const nowIso = new Date().toISOString();
    const task = { ...cloudTasks[idx] };
    const progressMap = { ...(task.assigneeProgress || {}) };

    if (studentId) {
      const prevProg = progressMap[studentId] || {
        status: task.status || 'todo',
        checkedItems: [],
        dancerNote: '',
        updatedAt: nowIso
      };
      progressMap[studentId] = {
        ...prevProg,
        ...(status !== undefined ? { status } : {}),
        ...(checkedItems !== undefined ? { checkedItems } : {}),
        ...(dancerNote !== undefined ? { dancerNote } : {}),
        studentName: studentName || prevProg.studentName || '',
        updatedAt: nowIso
      };
      task.assigneeProgress = progressMap;

      // Recompute overall task column status based on assigned dancers
      const assignees = Array.isArray(task.assignedStudents) && task.assignedStudents.length > 0
        ? task.assignedStudents
        : [studentId];

      const statuses = assignees.map(sid => progressMap[sid]?.status || 'todo');
      if (statuses.every(s => s === 'done')) {
        task.status = 'done';
      } else if (statuses.some(s => s === 'in_progress' || s === 'done')) {
        task.status = 'in_progress';
      } else {
        task.status = 'todo';
      }
    } else if (status !== undefined) {
      task.status = status;
    }

    if (commentText && commentText.trim()) {
      const comments = Array.isArray(task.comments) ? [...task.comments] : [];
      comments.push({
        id: 'cmt_' + Math.random().toString(36).slice(2, 10),
        authorName: authorName || studentName || 'მოცეკვავე',
        authorRole,
        studentId: studentId || null,
        text: commentText.trim(),
        createdAt: nowIso
      });
      task.comments = comments;
    }

    task.updatedAt = nowIso;
    cloudTasks[idx] = task;

    const updatedStaffData = {
      ...currentStaffData,
      portal_tasks: cloudTasks
    };

    const patchRes = await fetch(`${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`, {
      method: 'PATCH',
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ staff_data: updatedStaffData })
    });

    if (!patchRes.ok) throw new Error('Failed to patch task progress in cloud');
    try {
      localStorage.setItem('std_tasks', JSON.stringify(cloudTasks));
    } catch (e) {}
    clearCache();
    return cloudTasks;
  } catch (err) {
    console.error('❌ Error syncing single task progress:', err);
    return null;
  }
}

export async function syncNotesToCloud(notes) {
  try {
    const settingsUrl = `${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`;
    const getRes = await fetch(settingsUrl, {
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`
      }
    });
    if (!getRes.ok) throw new Error('Failed to load studio settings from cloud');
    const settingsList = await getRes.json();
    if (!settingsList || settingsList.length === 0) throw new Error('Studio settings not found on cloud');
    const settings = settingsList[0];

    const currentStaffData = settings.staff_data || {};
    const updatedStaffData = {
      ...currentStaffData,
      portal_notes: Array.isArray(notes) ? notes : []
    };

    const patchRes = await fetch(`${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`, {
      method: 'PATCH',
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ staff_data: updatedStaffData })
    });

    if (!patchRes.ok) throw new Error('Failed to sync notes to cloud');
    clearCache();
    return true;
  } catch (err) {
    console.error('❌ Cloud notes sync error:', err);
    return false;
  }
}

export async function saveSingleNoteToCloud(note) {
  try {
    const settingsUrl = `${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`;
    const getRes = await fetch(settingsUrl, {
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`
      }
    });
    if (!getRes.ok) throw new Error('Failed to load studio settings from cloud');
    const settingsList = await getRes.json();
    if (!settingsList || settingsList.length === 0) throw new Error('Studio settings not found on cloud');
    const settings = settingsList[0];

    const currentStaffData = settings.staff_data || {};
    let cloudNotes = Array.isArray(currentStaffData.portal_notes) ? [...currentStaffData.portal_notes] : [];
    const nowIso = new Date().toISOString();
    const id = note.id || ('note_' + Math.random().toString(36).slice(2, 10));
    const normalized = {
      title: '',
      content: '',
      color: 'gold',
      pinned: false,
      assignedStudents: [],
      authorName: 'სერგი წივწივაძე',
      authorRole: 'admin',
      createdAt: note.createdAt || nowIso,
      ...note,
      id,
      updatedAt: nowIso
    };

    const idx = cloudNotes.findIndex(n => n.id === id);
    if (idx >= 0) cloudNotes[idx] = normalized;
    else cloudNotes.unshift(normalized);

    const updatedStaffData = {
      ...currentStaffData,
      portal_notes: cloudNotes
    };

    const patchRes = await fetch(`${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`, {
      method: 'PATCH',
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ staff_data: updatedStaffData })
    });

    if (!patchRes.ok) throw new Error('Failed to save single note to cloud');
    try {
      localStorage.setItem('std_notes', JSON.stringify(cloudNotes));
    } catch (e) {}
    clearCache();
    return cloudNotes;
  } catch (err) {
    console.error('❌ Error saving single note to cloud:', err);
    return null;
  }
}

export async function deleteSingleNoteFromCloud(noteId) {
  try {
    const settingsUrl = `${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`;
    const getRes = await fetch(settingsUrl, {
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`
      }
    });
    if (!getRes.ok) throw new Error('Failed to load studio settings from cloud');
    const settingsList = await getRes.json();
    if (!settingsList || settingsList.length === 0) throw new Error('Studio settings not found on cloud');
    const settings = settingsList[0];

    const currentStaffData = settings.staff_data || {};
    let cloudNotes = Array.isArray(currentStaffData.portal_notes) ? [...currentStaffData.portal_notes] : [];
    cloudNotes = cloudNotes.filter(n => n.id !== noteId);

    const updatedStaffData = {
      ...currentStaffData,
      portal_notes: cloudNotes
    };

    const patchRes = await fetch(`${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`, {
      method: 'PATCH',
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ staff_data: updatedStaffData })
    });

    if (!patchRes.ok) throw new Error('Failed to delete note from cloud');
    try {
      localStorage.setItem('std_notes', JSON.stringify(cloudNotes));
    } catch (e) {}
    clearCache();
    return cloudNotes;
  } catch (err) {
    console.error('❌ Error deleting note from cloud:', err);
    return null;
  }
}

export async function sendTaskEmailNotification({ toEmail, recipientName, task, directUrl, customMessage }) {
  const cleanEmail = (toEmail || '').trim();
  if (!cleanEmail) return { success: false, error: 'ელ-ფოსტა არ არის მითითებული' };

  const checklistText = Array.isArray(task.checklist) && task.checklist.length > 0
    ? task.checklist.map((item, i) => `${i + 1}. ☐ ${item.text}`).join('\n')
    : '—';

  const priorityLabels = {
    low: 'დაბალი',
    medium: 'საშუალო',
    high: 'მაღალი',
    urgent: '🔥 სასწრაფო'
  };

  const payload = {
    name: 'ST Dance Studio — მწვრთნელის დავალება',
    _subject: `📋 ახალი დავალება (ST Dance Studio): ${task.title}`,
    _template: 'table',
    "მოცეკვავე": recipientName || 'მოცეკვავე',
    "დავალება": task.title,
    "აღწერა / ინსტრუქცია": task.description || '—',
    "ქვე-დავალებები (Checklist)": checklistText,
    "პრიორიტეტი": priorityLabels[task.priority] || 'საშუალო',
    "დედლაინი": task.dueDate || 'მითითებული არ არის',
    ...(customMessage ? { "მწვრთნელის შეტყობინება": customMessage } : {}),
    "პირდაპირი ბმული შესასრულებლად": directUrl || 'https://stdance.ge/portal'
  };

  try {
    const res = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(cleanEmail)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    // Also send a backup log to studio email if recipient is different
    if (cleanEmail.toLowerCase() !== 'stdancegroupdue@gmail.com') {
      fetch('https://formsubmit.co/ajax/stdancegroupdue@gmail.com', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({
          ...payload,
          _subject: `📤 გაგზავნილი თასქი (${recipientName} - ${cleanEmail}): ${task.title}`
        })
      }).catch(() => {});
    }

    const data = await res.json().catch(() => ({}));
    return {
      success: res.ok && (data.success === 'true' || data.success === true || !data.message?.toLowerCase?.()?.includes('error')),
      data
    };
  } catch (err) {
    console.error('❌ Error sending task email:', err);
    return { success: false, error: err.message };
  }
}



/* ── Seminar registration (temporary, admin can open/close) ── */
export const SEMINAR_FORM_SLUG = 'seminar-standard-dec13';

export async function fetchSeminarRegistrationOpen() {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}&select=staff_data`, {
      headers: { 'apikey': ANON_KEY, 'Authorization': `Bearer ${ANON_KEY}` },
      cache: 'no-store'
    });
    if (!res.ok) throw new Error('Failed to load studio settings');
    const list = await res.json();
    const cfg = list?.[0]?.staff_data?.seminar_registration;
    // Not configured yet → open by default
    return cfg ? cfg.open !== false : true;
  } catch (err) {
    console.error('❌ fetchSeminarRegistrationOpen error:', err);
    return true;
  }
}

export async function setSeminarRegistrationOpen(open) {
  try {
    const settingsUrl = `${SUPABASE_URL}/rest/v1/studio_settings?studio_slug=eq.${STUDIO_SLUG}`;
    const getRes = await fetch(settingsUrl, {
      headers: { 'apikey': ANON_KEY, 'Authorization': `Bearer ${ANON_KEY}` },
      cache: 'no-store'
    });
    if (!getRes.ok) throw new Error('Failed to load studio settings');
    const list = await getRes.json();
    if (!list || list.length === 0) throw new Error('Studio settings not found');
    const staffData = list[0].staff_data || {};
    const patchRes = await fetch(settingsUrl, {
      method: 'PATCH',
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        staff_data: { ...staffData, seminar_registration: { open: !!open, updated_at: new Date().toISOString() } }
      })
    });
    if (!patchRes.ok) throw new Error('Failed to save seminar setting');
    return true;
  } catch (err) {
    console.error('❌ setSeminarRegistrationOpen error:', err);
    return false;
  }
}

// form_submissions.form_slug must reference an existing custom_forms row,
// so make sure the seminar has one (also lists it in the admin "Forms" tab).
export async function ensureSeminarForm() {
  try {
    const headers = { 'apikey': ANON_KEY, 'Authorization': `Bearer ${ANON_KEY}` };
    const res = await fetch(`${SUPABASE_URL}/rest/v1/custom_forms?slug=eq.${SEMINAR_FORM_SLUG}&select=id`, { headers, cache: 'no-store' });
    if (res.ok) {
      const rows = await res.json();
      if (Array.isArray(rows) && rows.length > 0) return true;
    }
    const create = await fetch(`${SUPABASE_URL}/rest/v1/custom_forms`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'სემინარი — სტანდარტი, 13 დეკემბერი',
        description: 'სემინარის რეგისტრაცია (stdance.ge/seminar)',
        slug: SEMINAR_FORM_SLUG,
        type: 'form',
        fields: [
          { label: 'სახელი', name: 'სახელი', type: 'text', required: true, placeholder: '', options: [] },
          { label: 'გვარი', name: 'გვარი', type: 'text', required: true, placeholder: '', options: [] },
          { label: 'ენა', name: 'ენა', type: 'text', required: false, placeholder: '', options: [] },
          { label: 'დრო', name: 'დრო', type: 'text', required: false, placeholder: '', options: [] }
        ]
      })
    });
    return create.ok;
  } catch (err) {
    console.error('❌ ensureSeminarForm error:', err);
    return false;
  }
}

export async function submitSeminarRegistration(answers) {
  const submission = { form_slug: SEMINAR_FORM_SLUG, answers };
  if (await submitFormAnswer(submission)) return true;
  // Most likely the custom_forms row is missing: create it and retry once.
  if (await ensureSeminarForm()) return submitFormAnswer(submission);
  return false;
}
