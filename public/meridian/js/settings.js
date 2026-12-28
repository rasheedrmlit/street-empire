// Player settings, key bindings and records, kept in this browser.
export const ACTIONS = [['up', 'Forward', 'KeyW'], ['down', 'Back', 'KeyS'], ['left', 'Left', 'KeyA'], ['right', 'Right', 'KeyD'], ['sprint', 'Sprint', 'ShiftLeft'], ['jump', 'Jump, climb', 'Space'], ['crouch', 'Crouch, slide', 'KeyC'], ['use', 'Use', 'KeyE'], ['reload', 'Reload', 'KeyR'], ['frag', 'Grenade', 'KeyG'], ['melee', 'Knife', 'KeyV'], ['order', 'Send or recall squad', 'KeyQ'], ['nvg', 'Night vision', 'KeyN']];
const DEFAULTS = { sens: 1, aimSens: 1, fov: 72, volume: .8, music: .6, quality: 'auto', invert: false, toggleAim: false, shake: true, subtitles: true, assist: true, keys: Object.fromEntries(ACTIONS.map(([id, , k]) => [id, k])) };
const NAME = 'meridian.v2'; let data = {}; try { data = JSON.parse(localStorage.getItem(NAME)) || {}; } catch { /* start fresh */ }
export const settings = { ...DEFAULTS, ...data.settings, keys: { ...DEFAULTS.keys, ...data.settings?.keys } }, records = data.records || {}, last = { op: 'port', mode: 'mission', difficulty: 'regular', ...data.last };
export function save() { try { localStorage.setItem(NAME, JSON.stringify({ settings, records, last })); } catch { /* private mode */ } }
export function resetSettings() { Object.assign(settings, DEFAULTS, { keys: { ...DEFAULTS.keys } }); save(); }
export const keyName = (code) => ({ Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', AltLeft: 'Alt' })[code] || code.replace(/^Key|^Digit/, '').replace(/^Arrow/, '');
