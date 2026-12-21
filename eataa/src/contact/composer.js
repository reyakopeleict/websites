import { chosen, list, NAMES, ORDER } from '../enquiry.js';

const TO = 'info@eataa.co.za';

export function compose({ name, business, services, unsure, phone, message }) {
  const who = business || name;
  const wanted = services.map((id) => NAMES[id]);
  const subject = `Enquiry${who ? ` from ${who}` : ''}${wanted.length === 4 ? ': all four services' : wanted.length ? `: ${list(wanted)}` : ''}`;
  const opening = name ? `My name is ${name}${business ? ` and I am writing from ${business}` : ''}.` : business ? `I am writing from ${business}.` : '';
  const need = [
    wanted.length ? `I need help with ${list(wanted)}.` : '',
    unsure ? (wanted.length ? 'I would also like to talk through what else you can help me with.' : 'I would like to talk through what you can help me with.') : '',
  ].filter(Boolean).join('\n');
  const body = [
    'Hello EATAA',
    [opening, need].filter(Boolean).join('\n'),
    message,
    phone ? `Please phone me on ${phone}.` : '',
    `Thank you${name ? `\n${name}` : ''}`,
  ].filter(Boolean).join('\n\n');
  return { subject, body };
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const before = document.activeElement;
    const area = Object.assign(document.createElement('textarea'), { value: text, ariaHidden: 'true' });
    area.style.cssText = 'position:fixed;opacity:0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    before?.focus({ preventScroll: true });
    return ok;
  }
}

// South African numbers have 10 digits, or 11 with the 27 in front. Longer is fine: extensions, +27 (0)72.
export function phoneProblem(phone) {
  if (!phone) return '';
  if (/[a-z]/i.test(phone)) return 'Please use numbers only, for example 072 349 0320.';
  const digits = phone.replace(/\D/g, '');
  const least = digits.startsWith('0') ? 10 : digits.startsWith('27') ? 11 : 9;
  return digits.length < least ? 'Please check this number. It looks too short.' : '';
}

// Says on the button itself that it worked, then goes back.
export function confirm(button, text) {
  button.dataset.label ||= button.textContent;
  button.textContent = text;
  clearTimeout(button.timer);
  button.timer = setTimeout(() => { button.textContent = button.dataset.label; }, 2400);
}

const node = (tag, properties, ...children) => {
  const element = Object.assign(document.createElement(tag), properties);
  element.append(...children);
  return element;
};

export function composer() {
  const form = document.querySelector('#write');
  const { elements } = form;
  const subjectOut = form.querySelector('[data-subject]');
  const bodyOut = form.querySelector('[data-body]');
  const after = form.querySelector('.letter-after');
  const address = form.querySelector('.letter-address');
  const announce = document.querySelector('#announce');
  const summary = form.querySelector('.write-summary');
  const help = form.querySelector('#services-help');
  const limit = form.querySelector('#message-help');
  const advice = limit.textContent;
  const boxes = [...elements.service];
  const write = (target, text) => { if (target.textContent !== text) target.textContent = text; }; // an unchanged live region stays quiet

  const read = () => {
    const picked = boxes.filter((b) => b.checked).map((b) => b.value);
    return {
      name: elements.name.value.trim(),
      business: elements.business.value.trim(),
      phone: elements.phone.value.trim(),
      message: elements.message.value.trim(),
      services: ORDER.filter((id) => picked.includes(id)),
      unsure: picked.includes('unsure'),
    };
  };

  let wasFull = false;
  const render = () => {
    const { subject, body } = compose(read());
    if (subjectOut.textContent !== subject || bodyOut.textContent !== body) answer(false); // what we said was about the old message
    write(subjectOut, subject);
    write(bodyOut, body);
    const full = elements.message.value.length >= elements.message.maxLength;
    write(limit, full ? 'That is all that fits here. You can add more in your email app.' : advice);
    if (full && !wasFull) announce.textContent = limit.textContent;
    wasFull = full;
  };

  const checks = {
    services: { fields: boxes, problem: (d) => (d.services.length || d.unsure ? '' : 'Please choose at least one, or choose \u201CI am not sure yet\u201D.') },
    name: { fields: [elements.name], problem: (d) => (d.name ? '' : 'Please add your name, so we know who is writing.') },
    phone: { fields: [elements.phone], problem: (d) => phoneProblem(d.phone) },
  };
  const shown = new Set(); // problems the visitor can currently see
  let purpose = 'we open your email';

  const show = (id, text) => {
    const line = form.querySelector(`#${id}-error`);
    write(line, text);
    line.hidden = !text;
    for (const field of checks[id].fields) {
      if (text) field.setAttribute('aria-invalid', 'true');
      else field.removeAttribute('aria-invalid');
    }
    if (text) shown.add(id);
    else shown.delete(id);
    summary.hidden = !shown.size;
    write(summary, shown.size ? `Please fix ${['one thing', 'two things', 'three things'][shown.size - 1]} before ${purpose}.` : '');
  };

  // Looks at everything and takes the visitor to the first problem. Only ever runs when a button asks for it.
  const validate = (reason) => {
    purpose = reason;
    const data = read();
    for (const id in checks) show(id, checks[id].problem(data));
    const first = Object.keys(checks).find((id) => shown.has(id));
    if (!first) return data;
    checks[first].fields[0].focus();
    return null;
  };

  // While somebody is typing, a problem they can see may disappear, but no new one appears.
  const recheck = () => {
    const data = read();
    for (const id of [...shown]) show(id, checks[id].problem(data));
  };

  // The button stays outside the live region, or pressing it would have the whole answer read out again.
  function answer(withAddress, ...content) {
    after.replaceChildren(...content);
    address.hidden = !withAddress;
    if (content.length) (withAddress ? address : after).scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }
  const mail = () => node('a', { href: `mailto:${TO}`, textContent: TO });
  const call = () => node('a', { href: 'tel:+27723490320', textContent: '072 349 0320' });
  const strong = (text) => node('strong', { textContent: text });

  form.addEventListener('input', (event) => {
    if (event.target.name === 'service' && event.target.value !== 'unsure') chosen.set(event.target.value, event.target.checked, 'form');
    recheck();
    render();
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const data = validate('we open your email');
    if (!data) return;
    const { subject, body } = compose(data);
    location.href = `mailto:${TO}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\n/g, '\r\n'))}`;
    answer(
      true,
      node('p', {}, strong('Check your email app'), 'Your message should be open there, ready to send. Read it through, then press send.'),
      node('p', {}, strong('Did nothing open?'), 'Copy the message and send it to ', mail(), ' from any email account, or call us on ', call(), '.'),
    );
  });
  address.addEventListener('click', async () => {
    const ok = await copyText(TO);
    confirm(address, ok ? 'Email address copied' : TO);
    announce.textContent = ok ? 'Email address copied.' : `We could not copy it for you. Our email address is ${TO}.`;
  });

  form.querySelector('[data-copy-letter]').addEventListener('click', async ({ currentTarget: button }) => {
    const data = validate('you copy your message');
    if (!data) return;
    const { subject, body } = compose(data);
    const ok = await copyText(body);
    if (ok) confirm(button, 'Message copied');
    answer(false, ok
      ? node('p', {}, 'Message copied. Paste it into an email to ', mail(), `, with the subject \u201C${subject}\u201D.`)
      : node('p', {}, 'We could not copy it for you. Press and hold the message to select it, then copy.'));
  });

  chosen.subscribe((state) => {
    for (const box of boxes) if (box.value !== 'unsure') box.checked = !!state[box.value];
    const byHand = ORDER.filter((id) => state[id] === 'hand');
    write(help, byHand.length ? `You handed over ${list(byHand.map((id) => NAMES[id]))}. Change this if you like.` : 'Choose as many as you like.');
    recheck();
    render();
  });

  // Coming back to the page, the browser refills the form without telling anyone.
  addEventListener('pageshow', () => {
    const ticked = boxes.map((box) => box.checked); // read them all first: every change below redraws the boxes
    boxes.forEach((box, i) => box.value !== 'unsure' && chosen.set(box.value, ticked[i], 'form'));
    render();
  });
}
