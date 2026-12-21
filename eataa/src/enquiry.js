// The one list of services the visitor has chosen, shared by the hero, the service sections and the form.
export const ORDER = ['accounting', 'administration', 'human-resources', 'marketing'];
export const NAMES = { accounting: 'accounting', administration: 'administration', 'human-resources': 'human resources', marketing: 'marketing' };

export const list = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);

const state = {};
const listeners = [];

export const chosen = {
  has: (id) => !!state[id],
  set(id, on, from) {
    if (!!state[id] === on) return;
    if (on) state[id] = from;
    else delete state[id];
    for (const listener of listeners) listener(state, { id, on, from });
  },
  subscribe(listener) {
    listeners.push(listener);
    listener(state, {});
  },
};
