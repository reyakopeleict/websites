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
    const area = Object.assign(document.createElement('textarea'), { value: text });
    area.style.cssText = 'position:fixed;opacity:0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}

export function composer() {
  const form = document.querySelector('#write');
  const subjectOut = form.querySelector('[data-subject]');
  const bodyOut = form.querySelector('[data-body]');
  const after = form.querySelector('.letter-after');
  const summary = form.querySelector('.write-summary');
  const help = form.querySelector('#services-help');
  const boxes = [...form.elements.service];

  const read = () => {
    const picked = boxes.filter((b) => b.checked).map((b) => b.value);
    return {
      name: form.elements.name.value.trim(),
      business: form.elements.business.value.trim(),
      phone: form.elements.phone.value.trim(),
      message: form.elements.message.value.trim(),
      services: ORDER.filter((id) => picked.includes(id)),
      unsure: picked.includes('unsure'),
    };
  };

  const render = () => {
    const { subject, body } = compose(read());
    subjectOut.textContent = subject;
    bodyOut.textContent = body;
  };

  const setError = (id, field, text) => {
    const node = form.querySelector(`#${id}`);
    node.textContent = text;
    node.hidden = !text;
    if (field) {
      if (text) field.setAttribute('aria-invalid', 'true');
      else field.removeAttribute('aria-invalid');
    }
    return !!text;
  };

  const validate = () => {
    const data = read();
    const digits = data.phone.replace(/\D/g, '');
    const phoneProblem = !data.phone ? '' : /[a-z]/i.test(data.phone) ? 'Please use numbers only, for example 072 349 0320.' : digits.length < 9 ? 'Please check this number. It looks too short.' : '';
    const problems = [
      setError('services-error', null, data.services.length || data.unsure ? '' : 'Please choose at least one, or choose \u201CI am not sure yet\u201D.') && boxes[0],
      setError('name-error', form.elements.name, data.name ? '' : 'Please add your name, so we know who is writing.') && form.elements.name,
      setError('phone-error', form.elements.phone, phoneProblem) && form.elements.phone,
    ].filter(Boolean);
    summary.hidden = !problems.length;
    summary.textContent = problems.length === 1 ? 'Please fix one thing before we open your email.' : problems.length ? `Please fix ${problems.length === 2 ? 'two' : 'three'} things before we open your email.` : '';
    problems[0]?.focus();
    return !problems.length && data;
  };

  let tried = false;
  form.addEventListener('input', (event) => {
    if (event.target.name === 'service' && event.target.value !== 'unsure') chosen.set(event.target.value, event.target.checked, 'form');
    if (tried) {
      const focus = document.activeElement;
      validate();
      focus?.focus();
    }
    render();
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    tried = true;
    const data = validate();
    if (!data) return;
    const { subject, body } = compose(data);
    location.href = `mailto:${TO}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\n/g, '\r\n'))}`;
    after.replaceChildren();
    const heading = Object.assign(document.createElement('p'), { textContent: 'Check your email app. Your message should be open there, ready to send. Read it through, then press send.' });
    const fallback = Object.assign(document.createElement('p'), { textContent: `Did nothing open? Copy the message and send it to ${TO} from any email account, or call us on 072 349 0320.` });
    after.append(heading, fallback);
  });

  form.querySelector('[data-copy-letter]').addEventListener('click', async () => {
    const ok = await copyText(compose(read()).body);
    after.textContent = ok ? `Message copied. Paste it into an email to ${TO}.` : 'We could not copy it for you. Press and hold the message to select it, then copy.';
  });

  chosen.subscribe((state) => {
    for (const box of boxes) if (box.value !== 'unsure') box.checked = !!state[box.value];
    const byHand = ORDER.filter((id) => state[id] === 'hand');
    help.textContent = byHand.length ? `You handed over ${list(byHand.map((id) => NAMES[id]))}. Change this if you like.` : 'Choose as many as you like.';
    render();
  });
  render();
}
