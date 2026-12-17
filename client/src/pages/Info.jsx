import { Link, Navigate, useParams } from 'react-router-dom';
import { postForm } from '../lib/storage.js';
import { useSettings } from '../settings.jsx';

const FAQ = [
  ['How does it work?', 'Tap Start chatting, agree to the 18+ rules, choose Worldwide or Only Bangladesh, and you are paired with one random stranger for anonymous text chat.'],
  ['Am I anonymous?', 'Yes. No signup, no profile, no name. You get a random anonymous ID stored only in your browser.'],
  ['How do games work?', 'Open the Games tab during a chat and invite the stranger. They can accept or decline. Games are played live and nothing is saved.'],
  ['How do friends work?', 'After about 10 messages you may both choose "Stay in touch". Friend codes are saved in your browser — clearing browser data deletes them.'],
  ['Why do messages show ***?', 'Our filter masks banned words and personal details like phone numbers, emails, social handles and links.'],
  ['Why was I banned?', 'Repeated rule-breaking adds strikes. Too many strikes means a temporary ban. You can appeal from the ban screen.'],
  ['How do I delete my data?', 'Clear your browser data for this site. Unreported chats are deleted when both people leave.'],
];

function Form({ kind, title, hint, types }) {
  const { toast } = useSettings();
  const submit = async (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    await postForm('/api/' + kind, { type: d.get('type'), email: d.get('email'), message: d.get('message') });
    toast('Sent. Thank you!'); e.target.reset();
  };
  return (
    <form onSubmit={submit}>
      <h3>{title}</h3><p className="small">{hint}</p>
      {types && <select className="field" name="type">{types.map((t) => <option key={t}>{t}</option>)}</select>}
      <textarea className="field" name="message" required placeholder="Your message" />
      <input className="field" type="email" name="email" placeholder="Email (optional)" />
      <button className="primary">Send</button>
    </form>
  );
}

const PAGES = {
  help: ['Help Center', <>
    {FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
    <Form kind="help" title="Ask a question" hint="We read everything." />
  </>],
  feedback: ['Feedback', <Form kind="feedback" title="Tell us what to fix or build next" hint="e.g. new games, voice notes, interests matching…" types={['An idea', 'A bug', 'General']} />],
  safety: ['Safety', <>
    <p><b>18+ only.</b> Never involve anyone under 18 — that is the most serious offence here.</p>
    <p>Never share your phone, address, school, or socials, and do not move to other apps with a stranger. Our filter masks personal details and banned words.</p>
    <p>Use <b>Report</b> and <b>Block</b> in the ⋮ menu anytime. Blocked strangers are never matched with you again. Repeat offences lead to temporary, then permanent, bans with an appeal option.</p>
    <p>Beware scams: anyone asking for money, codes, or personal info is breaking the rules — report them.</p>
  </>],
  terms: ['Terms', <>
    <p>You must be 18 or older to use this site.</p>
    <p>No abuse, harassment, hate, sexual content, anything involving minors, spam, scams, ads, links, personal-data harvesting, bots, or evading bans.</p>
    <p>The service is provided "as is". Chatting with strangers is at your own risk. We may warn, ban, or remove anyone who breaks these rules, and may update these terms.</p>
  </>],
  privacy: ['Privacy', <>
    <p>No account data. We store an anonymous ID and friend code in your browser, plus your settings (theme, sound).</p>
    <p>Unreported chats are not kept after both people leave. Reported chats may be kept for safety review. Your IP address may be used for abuse prevention and bans. We do not sell your data. Delete everything by clearing your browser data for this site.</p>
  </>],
};

/* One component for every static page: /help /feedback /safety /terms /privacy */
export default function Info() {
  const { page } = useParams();
  const p = PAGES[page];
  if (!p) return <Navigate to="/" replace />;
  return (
    <section className="card">
      <Link className="ghost" to="/more">← Back</Link>
      <h2>{p[0]}</h2>
      {p[1]}
    </section>
  );
}
