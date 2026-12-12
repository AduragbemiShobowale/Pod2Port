const URL = 'https://dbubyobpwrjmeycakejx.supabase.co/rest/v1/rpc/submit_enquiry';
const KEY = 'sb_publishable_4Y7yAd_jGZprqpsEs0HELw_vxX1IKxk';

export function mountContact(form = document.getElementById('contact-form')) {
  if (!form) return;
  const msg = form.querySelector('.cf-msg');
  const btn = form.querySelector('button[type=submit]');
  const say = (t, tone) => { msg.textContent = t; msg.className = 'cf-msg ' + (tone || ''); };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    if (f.website) return say('Thank you. We will be in touch.', 'ok'); // bot filled the hidden field
    if ((f.name || '').trim().length < 2) return say('Please add your name.', 'bad');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test((f.email || '').trim())) return say('Please add a valid email address.', 'bad');
    if ((f.message || '').trim().length < 10) return say('Please tell us a little more (at least 10 characters).', 'bad');
    btn.disabled = true; say('Sending…');
    try {
      const r = await fetch(URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: `Bearer ${KEY}` },
        body: JSON.stringify({ p_name: f.name, p_company: f.company, p_email: f.email, p_phone: f.phone, p_kind: f.kind, p_message: f.message }),
      });
      if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.message || 'Could not send. Please try again.'); }
      form.reset();
      say('Thank you. Your message reached the hub team, and we will reply by email or phone.', 'ok');
    } catch (err) { say(err.message, 'bad'); }
    btn.disabled = false;
  });
}
