import React from 'react';
import { q, rpc, supabase, useData, kg } from '../lib.js';
import { useAuth } from '../auth.jsx';
import { Btn, Chip, ErrorBox, GradeChip, Loading, Page, Stat } from '../ui.jsx';

export default function Trace() {
  const { profile } = useAuth();
  // a buyer traces only lots it owns now (not Sub-grade lots it sold on)
  const d = useData(() => { let s = supabase.from('lots').select('id, code, grade, status, net_kg, lot_farmers(kg, farmers(id, full_name, plots(id, hectares, lat, lng, boundary, forest_check)))'); if (profile.role === 'client') s = s.eq('client_id', profile.client_id); return q(s.order('code')); }, []);
  const ps = useData(() => rpc('pack_status'), []);
  const lots = d.data || [];
  const pack = new Map((ps.data || []).map((x) => [x.lot_id, x]));
  const packed = (ps.data || []).filter((x) => x.container);
  const done = packed.filter((x) => x.complete).length;
  const plots = new Map();
  lots.forEach((l) => l.lot_farmers.forEach((lf) => lf.farmers?.plots?.forEach((p) => plots.set(p.id, { ...p, farmer: lf.farmers.full_name }))));
  const clear = [...plots.values()].filter((p) => p.forest_check === 'clear').length;

  function download() {
    const features = [];
    lots.forEach((l) => l.lot_farmers.forEach((lf) => lf.farmers?.plots?.forEach((p) => {
      features.push({
        type: 'Feature',
        geometry: p.boundary && p.boundary.type ? p.boundary : { type: 'Point', coordinates: [Number(p.lng), Number(p.lat)] },
        properties: { lot: l.code, grade: l.grade, farmer: lf.farmers.full_name, kg_in_lot: Number(lf.kg), hectares: Number(p.hectares), forest_check: p.forest_check, country: 'NG', commodity: 'cocoa' },
      });
    })));
    const blob = new Blob([JSON.stringify({ type: 'FeatureCollection', features }, null, 2)], { type: 'application/geo+json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'pod2port-plots.geojson'; a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <Page title="Traceability" sub="Which farmers and plots are behind every lot you buy. Download it for your due-diligence file."
      actions={<Btn icon="download" onClick={download} disabled={!lots.length}>Download GeoJSON</Btn>}>
      {d.loading ? <Loading /> : d.error ? <ErrorBox error={d.error} /> : (
        <>
          <div className="stats">
            <Stat icon="sack" label="Lots" value={lots.length} />
            <Stat icon="map" label="Plots behind them" value={plots.size} />
            <Stat icon="check" label="Plots clear of forest" value={`${clear} of ${plots.size}`} tone={clear === plots.size ? 'ok' : 'warn'} />
            <Stat icon="seal" label="Pack complete (lots in containers)" value={ps.loading ? '…' : `${done} of ${packed.length}`} tone={done === packed.length ? 'ok' : 'warn'} />
          </div>
          <p className="muted small">A lot's pack is complete when it has farmers, every plot is mapped (a boundary above 4 ha) and clear of forest, and the lot has a grade, a container and a seal number.</p>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Lot</th><th>Grade</th><th>Farmer</th><th className="num">Cocoa</th><th className="num">Plot</th><th>Location</th><th>Forest check</th><th>Pack</th></tr></thead>
              <tbody>
                {lots.flatMap((l) => l.lot_farmers.map((lf, i) => {
                  const p = lf.farmers?.plots?.[0];
                  return (
                    <tr key={l.id + i}>
                      <td>{i === 0 ? <b>{l.code}</b> : ''}</td>
                      <td>{i === 0 ? <GradeChip grade={l.grade} /> : ''}</td>
                      <td>{lf.farmers?.full_name}</td>
                      <td className="num">{kg(lf.kg)}</td>
                      <td className="num">{p ? `${p.hectares} ha` : '—'}</td>
                      <td>{p ? <a className="link" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=15/${p.lat}/${p.lng}`}>{Number(p.lat).toFixed(4)}, {Number(p.lng).toFixed(4)}</a> : '—'}{p?.boundary ? ' · boundary' : ''}</td>
                      <td>{p ? <Chip status={p.forest_check}>{p.forest_check}</Chip> : '—'}</td>
                      <td>{i === 0 ? packCell(pack.get(l.id)) : ''}</td>
                    </tr>
                  );
                }))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Page>
  );
}

function packCell(x) {
  if (!x) return <span className="muted">—</span>;
  if (x.complete) return <span className="chip ok">Complete · {x.seal}</span>;
  return <span className="chip warn">Needs {x.missing.join(', ')}</span>;
}
