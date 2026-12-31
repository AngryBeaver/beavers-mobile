/** The window on a screen that is no phone. On a phone css/mobile-sheet.css makes it the whole screen. */
const WIDTH = 400;
const HEIGHT = 800;

/** dnd5e keeps 200px to 250px of a row for the name of an item and drops columns for it. A phone has less to give. */
const NAME_MIN_WIDTH = 130;
/**
 * dnd5e drops the columns of the lowest priority first, and on a phone that leaves the attack or save of a weapon
 * or spell without its damage. What an item rolls goes before everything but the controls (1000).
 */
const ROLL_PRIORITIES: Record<string, number> = { roll: 950, formula: 900 };

/** @param section a section of dnd5e's inventory element, its columns as ids or as column objects */
function preferRolls(section: any) {
  section.minWidth = NAME_MIN_WIDTH;
  section.columns = section.columns?.map((column: any) => {
    const id = typeof column === "string" ? column : column.id;
    if (!(id in ROLL_PRIORITIES)) return column;
    return { ...(typeof column === "string" ? { id } : column), priority: ROLL_PRIORITIES[id] };
  });
}

/**
 * What every mobile sheet does: dnd5e's own sheet (same parts, same templates, same behaviour) with the class
 * "beavers-mobile", 400px, its size never stored; the item lists keep what an item rolls. css/mobile-sheet.css does
 * the layout. dnd5e 5 and 6 share the parts and class names this relies on.
 */
function mobileSheet(Base: any) {
  return class MobileSheet extends Base {
    static DEFAULT_OPTIONS = {
      classes: ["beavers-mobile"],
      position: { width: WIDTH, height: HEIGHT },
      // A double tap on the header would minimize the sheet
      window: { resizable: false, minimizable: false },
    };

    constructor(options: any = {}) {
      // dnd5e opens a sheet in the size the user last gave the desktop sheet, unless a size is passed
      super({ ...options, position: { width: WIDTH, height: HEIGHT, ...options.position } });
    }

    /** dnd5e stores the sheet's size per user, not per device: the phone's size must not become the desktop's. */
    _saveSheetPosition() {}

    async _configureInventorySections(sections: any[]) {
      await super._configureInventorySections(sections);
      sections.forEach(preferRolls);
    }

    _prepareSpellbook(context: any) {
      const spellbook = super._prepareSpellbook(context);
      Object.values(spellbook).forEach(preferRolls);
      return spellbook;
    }
  };
}

/**
 * dnd5e's character sheet in one column.
 * @param Base dnd5e.applications.actor.CharacterActorSheet
 */
export function createMobileSheet(Base: any) {
  return class MobileCharacterSheet extends mobileSheet(Base) {
    async _onFirstRender(context: any, options: any) {
      await super._onFirstRender(context, options);
      // dnd5e lays the ability scores over the header, outside of what scrolls. Put them into the column.
      // Foundry replaces a part where it stands, so they stay there on every later render.
      const scores = this.element.querySelector(".ability-scores");
      const tabs = this.element.querySelector(".main-content > .tab-body");
      if (scores && tabs) tabs.before(scores);
    }
  };
}

/**
 * dnd5e's NPC sheet in one column: the header (portrait beside name, CR, AC and hit points; ability scores; legendary
 * actions), the sidebar (speed, skills, senses, traits) on the features tab, then the tab.
 * @param Base dnd5e.applications.actor.NPCActorSheet
 */
export function createMobileNpcSheet(Base: any) {
  return class MobileNpcSheet extends mobileSheet(Base) {
    async _onFirstRender(context: any, options: any) {
      await super._onFirstRender(context, options);
      // dnd5e keeps the header above what scrolls: on a phone it would take half the screen for good. Put it at the
      // top of what scrolls. Foundry replaces a part where it stands, so it stays there on every later render.
      const header = this.element.querySelector(".sheet-header");
      const body = this.element.querySelector(".sheet-body");
      if (header && body && header.parentElement !== body) body.prepend(header);
    }
  };
}
