import { Link } from 'react-router-dom';
import { useSettings } from '../settings.jsx';

const LINKS = [['help', 'Help Center'], ['feedback', 'Feedback'], ['safety', 'Safety'], ['terms', 'Terms'], ['privacy', 'Privacy']];
const Switch = ({ on, label, onClick }) => <button className="row" onClick={onClick}>{label}<span className={'sw' + (on ? ' on' : '')} /></button>;

export default function More() {
  const { settings, update, theme, toggleTheme } = useSettings();
  const alerts = async () => {
    if (!settings.alerts && 'Notification' in window) await Notification.requestPermission();
    update({ alerts: !settings.alerts });
  };
  return (
    <section className="card">
      <h2>More</h2>
      <Switch label="Dark mode" on={theme === 'dark'} onClick={toggleTheme} />
      <Switch label="Message sounds" on={settings.sound} onClick={() => update({ sound: !settings.sound })} />
      <Switch label="Browser alerts" on={settings.alerts} onClick={alerts} />
      <h3>About</h3>
      {LINKS.map(([to, label]) => <Link key={to} className="row" to={'/' + to}>{label} <span className="muted">›</span></Link>)}
    </section>
  );
}
