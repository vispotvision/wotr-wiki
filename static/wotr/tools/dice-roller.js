// The dice roller alone: the dice tool's roller view, with no tab strip (dice.js). A page may still turn the
// strip on with `tabs: on`; every other option is the dice tool's own.
import { mount as dice } from "./dice.js";

export const mount = (el, opts) => dice(el, { tabs: "off", ...(opts || {}), view: "roller" });
