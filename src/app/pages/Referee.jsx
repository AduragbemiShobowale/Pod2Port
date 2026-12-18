import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { rpc, useData, ago, when, kg } from '../lib.js';
import { Card, Empty, ErrorBox, GradeChip, Icon, Loading, Page, Stat } from '../ui.jsx';

const LATE_HOURS = 24;
const MEASURES = [
  ['moisture', 'Moisture', '%'], ['foreign_matter', 'Foreign matter', '%'], ['mouldy', 'Mouldy', '%'],
  ['slaty', 'Slaty', '%'], ['defective', 'Damaged', '%'], ['bean_count', 'Bean count', ''], ['placenta', 'Placenta', ''],
];
const show = (v, unit) => (v === true ? 'Found' : v === false ? 'None' : v == null ? '—' : `${Number(v)}${unit}`);
const hours = (h) => (h < 1 ? `${Math.round(h * 60)} min` : h < 48 ? `${Number(h).toFixed(1)} h` : `${Math.round(h / 24)} days`);

export default function Referee() {
  const { profile } = useAuth();
  const isManager = profile.role === 'hub_manager';
  const board = useData(() => rpc('referee_board'), []);
  const history = useData(() => rpc('referee_history', { p_days: 90 }), []);
  const cards = useData(() => rpc('grader_scorecard'), []);
  const pairs = useData(() => rpc('grader_agreement'), []);

  const waiting = board.data || [];
  const settled = history.data || [];
  const late = waiting.filter((w) => Number(w.hours_waiting) > LATE_HOURS).length;
  const oldest = waiting.length ? Math.max(...waiting.map((w) => Number(w.hours_waiting))) : null;
  const decide = settled.map((s) => Number(s.hours_to_decide)).sort((a, b) => a - b);
  const median = decide.length ? decide[Math.floor(decide.length / 2)] : null;

  return (
    <Page title="Referee" sub="Samples where the two graders' checks did not match, and how each dispute ended.">
      <div className="stats">
        <Stat icon="flask" label="Waiting for a referee" value={board.loading ? '…' : waiting.length} tone={waiting.length ? 'warn' : 'ok'} />
        <Stat icon="clock" label={`Waiting over ${LATE_HOURS} h`} value={board.loading ? '…' : late} tone={late ? 'bad' : 'ok'} />
        <Stat icon="clock" label="Longest wait now" value={oldest == null ? '—' : hours(oldest)} />
        <Stat icon="check" label="Settled, last 90 days" value={history.loading ? '…' : settled.length} />
        <Stat icon="activity" label="Typical time to decide" value={median == null ? '—' : hours(median)} />
      </div>

      {late > 0 && (
        <div className="alert bad">
          <Icon name="alert" />
          <div><b>{late} sample{late > 1 ? 's have' : ' has'} waited more than {LATE_HOURS} hours.</b>
            <span>The farmers cannot be paid until the lot is graded. Referee {late > 1 ? 'these' : 'it'} first.</span></div>
        </div>
      )}

      <section className="section">
        <div className="section-head"><h2>Waiting for a referee</h2>
          <small className="muted">Only the measures that differ are shown, not the numbers, so the referee grades blind.</small></div>
        {board.loading ? <Loading /> : board.error ? <ErrorBox error={board.error} retry={board.reload} /> : waiting.length === 0
          ? <Empty icon="check" title="No disputes waiting" text="Every sample checked twice has been settled." />
          : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Sample</th><th>Exporter</th><th>Size</th><th>Checks differ on</th><th>Checked by</th><th>Waiting</th><th /></tr></thead>
                <tbody>
                  {waiting.map((w) => {
                    const isLate = Number(w.hours_waiting) > LATE_HOURS;
                    return (
                      <tr key={w.sample_code}>
                        <td><b>{w.sample_code}</b><br /><small className="muted">Lot {w.lot_code}{w.round > 1 ? ` · round ${w.round}` : ''}</small></td>
                        <td>{w.client}</td>
                        <td>{w.bags} bags<br /><small className="muted">{kg(w.net_kg)}</small></td>
                        <td><div className="chips">{w.measures.map((m) => <span key={m} className="chip warn">{m}</span>)}</div></td>
                        <td>{w.first_grader}<br /><small className="muted">and {w.second_grader}</small></td>
                        <td className={isLate ? 'bad-text' : ''}>{hours(Number(w.hours_waiting))}<br /><small className="muted">since {when(w.disputed_at)}</small></td>
                        <td>{isManager
                          ? <Link className="btn primary small" to={`/grade?s=${w.sample_code}`}>Referee it</Link>
                          : <small className="muted">Hub manager<br />referees</small>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
      </section>

      <section className="section">
        <div className="section-head"><h2>Settled disputes</h2><small className="muted">Last 90 days. Open one to see all three checks.</small></div>
        {history.loading ? <Loading /> : history.error ? <ErrorBox error={history.error} retry={history.reload} /> : settled.length === 0
          ? <p className="muted">No disputes settled yet.</p>
          : (
            <div className="dispute-list">
              {settled.map((s) => {
                const closerName = s.closer === 'first' ? s.first_grader : s.closer === 'second' ? s.second_grader : null;
                return (
                  <details key={s.sample_code + s.round} className="card dispute">
                    <summary>
                      <span className="dispute-main"><b>{s.sample_code}</b><small className="muted">{s.client} · decided {ago(s.decided_at)} · took {hours(Number(s.hours_to_decide))}</small></span>
                      <span className="chips">{s.measures.map((m) => <span key={m} className="chip muted">{m}</span>)}</span>
                      <span className="dispute-side"><GradeChip grade={s.final_grade} /><small className="muted">{closerName ? `Referee closer to ${closerName}` : 'Referee between the two'}</small></span>
                    </summary>
                    <div className="table-wrap">
                      <table className="table compact">
                        <thead><tr><th>Measure</th><th>First · {s.first_grader}</th><th>Second · {s.second_grader}</th><th>Referee · {s.referee}</th></tr></thead>
                        <tbody>
                          {MEASURES.map(([k, label, unit]) => {
                            const differs = s.measures.includes(label.toLowerCase()) || (k === 'defective' && s.measures.includes('damaged'));
                            return (
                              <tr key={k} className={differs ? 'row-flag' : ''}>
                                <td>{label}</td><td>{show(s.first_check[k], unit)}</td><td>{show(s.second_check[k], unit)}</td><td><b>{show(s.referee_check[k], unit)}</b></td>
                              </tr>
                            );
                          })}
                          <tr><td>Grade it gives</td><td><GradeChip grade={s.first_check.grade} /></td><td><GradeChip grade={s.second_check.grade} /></td><td><GradeChip grade={s.referee_check.grade} /></td></tr>
                        </tbody>
                      </table>
                    </div>
                  </details>
                );
              })}
            </div>
          )}
      </section>

      <section className="section">
        <div className="section-head"><h2>Graders</h2><small className="muted">A grader the referee often sides against may need retraining or a meter check.</small></div>
        {cards.loading ? <Loading /> : cards.error ? <ErrorBox error={cards.error} /> : !cards.data?.length ? <p className="muted">No checks yet.</p> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Grader</th><th>Checks</th><th>In a dispute</th><th>Referee sided against</th><th>Referee sided with</th><th>Refereed</th></tr></thead>
              <tbody>
                {cards.data.map((c) => {
                  const rate = Number(c.checks) ? Math.round((100 * Number(c.disputes)) / Number(c.checks)) : 0;
                  return (
                    <tr key={c.grader}>
                      <td>{c.grader}</td><td>{c.checks}</td>
                      <td className={rate > 10 ? 'warn-text' : ''}>{c.disputes}{Number(c.checks) ? <small className="muted"> · {rate}%</small> : null}</td>
                      <td className={Number(c.referee_sided_against) > Number(c.referee_sided_with) ? 'bad-text' : ''}>{c.referee_sided_against}</td>
                      <td>{c.referee_sided_with}</td><td>{c.referee_checks}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {pairs.data?.length > 0 && (
          <Card className="pair-card">
            <h3>Pairs</h3>
            <div className="table-wrap">
              <table className="table compact">
                <thead><tr><th>Graders</th><th>Samples compared</th><th>Disagreed</th><th>Share</th><th>Last</th></tr></thead>
                <tbody>
                  {pairs.data.map((r) => (
                    <tr key={r.grader_a + r.grader_b}>
                      <td>{r.grader_a} &amp; {r.grader_b}</td><td>{r.compared}</td><td>{r.disagreed}</td>
                      <td className={Number(r.disagree_pct) > 10 ? 'warn-text' : ''}>{r.disagree_pct}%</td><td>{ago(r.last_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </section>
    </Page>
  );
}
