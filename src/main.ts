import { DeviceSetting, MODULE_ID, useMobileSheet } from "./core/mode.js";
import { createMobileNpcSheet, createMobileSheet } from "./sheet.js";

const onMobile = () => useMobileSheet(game.settings.get(MODULE_ID, "device") as DeviceSetting, window.innerWidth);

/**
 * Which sheet an actor opens is stored on the actor and in a world setting, the same for every device. A phone
 * needs the mobile sheet while the desktop keeps its own, so on a mobile device characters and NPCs answer with their
 * mobile sheet whatever is stored.
 * @param sheets the mobile sheet per actor type
 */
function patchSheetClass(sheets: Record<string, any>) {
  const proto = CONFIG.Actor.documentClass.prototype;
  const original = proto._getSheetClass;
  proto._getSheetClass = function () {
    const mobile = sheets[this.type];
    if (mobile && onMobile()) return mobile;
    return original.call(this);
  };
}

/**
 * dnd5e 6 calls Map.getOrInsert, which only the newest browsers have. Where it is missing the data of an actor is
 * not prepared to the end, e.g. with an enchanted weapon, and its sheet does not open. Phones are the ones behind.
 */
function polyfillGetOrInsert() {
  const methods: Record<string, (this: any, key: any, value: any) => any> = {
    getOrInsert(key, value) {
      if (!this.has(key)) this.set(key, value);
      return this.get(key);
    },
    getOrInsertComputed(key, compute) {
      if (!this.has(key)) this.set(key, compute(key));
      return this.get(key);
    },
  };
  for (const proto of [Map.prototype, WeakMap.prototype] as any[]) {
    for (const [name, value] of Object.entries(methods)) {
      if (typeof proto[name] === "function") continue;
      Object.defineProperty(proto, name, { value, writable: true, configurable: true });
    }
  }
}
polyfillGetOrInsert();

const RESOLUTION_ERRORS = ["ERROR.RESOLUTION.Screen", "ERROR.RESOLUTION.Scale", "ERROR.RESOLUTION.Window"];

/**
 * Foundry warns permanently that the window is smaller than 1024x768. With this module a small window is how it
 * is meant to be, and the warning lies over the sheet.
 */
function muteResolutionWarning() {
  const proto = CONFIG.ui.notifications.prototype;
  const original = proto.error;
  proto.error = function (message: any, ...rest: any[]) {
    // The key, or the text up to its first number where Foundry translates before it notifies
    const isResolution = RESOLUTION_ERRORS.some(
      (key) => message === key || String(message).startsWith(game.i18n.localize(key).split("{")[0]),
    );
    if (isResolution) return;
    return original.call(this, message, ...rest);
  };
}

Hooks.once("init", () => {
  const Base = globalThis.dnd5e?.applications?.actor?.CharacterActorSheet;
  if (!Base) return console.warn(`${MODULE_ID} | no dnd5e character sheet found, the mobile sheet is not available`);

  game.settings.register(MODULE_ID, "device", {
    name: "BEAVERS_MOBILE.device.name",
    hint: "BEAVERS_MOBILE.device.hint",
    scope: "client",
    config: true,
    type: String,
    choices: {
      auto: "BEAVERS_MOBILE.device.auto",
      always: "BEAVERS_MOBILE.device.always",
      never: "BEAVERS_MOBILE.device.never",
    },
    default: "auto",
    requiresReload: true,
  });

  const sheets: Record<string, any> = { character: createMobileSheet(Base) };
  const NpcBase = globalThis.dnd5e?.applications?.actor?.NPCActorSheet;
  if (NpcBase) sheets.npc = createMobileNpcSheet(NpcBase);
  else console.warn(`${MODULE_ID} | no dnd5e NPC sheet found, NPCs keep dnd5e's sheet`);
  // Also normal sheets: one can be chosen for a single actor on any device
  const labels: Record<string, string> = { character: "BEAVERS_MOBILE.sheet", npc: "BEAVERS_MOBILE.npcSheet" };
  for (const [type, sheet] of Object.entries(sheets)) {
    foundry.applications.apps.DocumentSheetConfig.registerSheet(Actor, MODULE_ID, sheet, {
      types: [type],
      makeDefault: false,
      label: labels[type],
    });
  }
  patchSheetClass(sheets);
  muteResolutionWarning();

  // On a phone the sheet is the game: open the user's character right away
  Hooks.once("ready", () => {
    if (onMobile()) game.user.character?.sheet?.render({ force: true });
  });
});
