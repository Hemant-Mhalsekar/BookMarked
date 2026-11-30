import ReaderPanel from './ReaderPanel'
import { SURFACES, TEXTURES } from './readerPrefs'

function Section({ title, children }) {
  return (
    <section className="flex flex-col gap-3 border-t border-[var(--r-line)] py-4 first:border-t-0 first:pt-1">
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--r-ink3)]">{title}</h3>
      {children}
    </section>
  )
}

function Segmented({ label, value, onChange, items }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-full bg-[var(--r-chip)] p-1">
      {items.map((item) => {
        const on = item.id === value
        return (
          <button key={String(item.id)} type="button" role="radio" aria-checked={on} onClick={() => onChange(item.id)}
                  className={`h-9 rounded-full text-sm font-medium transition-colors ${on ? 'bg-[var(--r-card)] text-[var(--r-ink)] shadow-md' : 'text-[var(--r-ink2)] hover:text-[var(--r-ink)]'}`}>
            {item.label}
          </button>
        )
      })}
    </div>
  )
}

function Toggle({ label, hint, checked, onToggle }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-[var(--r-ink3)]">{hint}</p>
      </div>
      <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={onToggle}
              className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${checked ? 'bg-[var(--r-accent)]' : 'bg-[var(--r-chip2)]'}`}>
        <span className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow-md transition-transform ${checked ? 'translate-x-5' : ''}`} />
      </button>
    </div>
  )
}

/** Background, paper texture, layout and feel. Saved on this device. */
export default function ReaderSettings({ open, onClose, surfaceClass, container, prefs, update, isNarrow }) {
  return (
    <ReaderPanel open={open} onClose={onClose} title="Reading settings" surfaceClass={surfaceClass} container={container}>
      <Section title="Background">
        <div role="radiogroup" aria-label="Reader background" className="grid grid-cols-5 gap-2">
          {SURFACES.map((s) => {
            const on = s.id === prefs.surface
            return (
              <button key={s.id} type="button" role="radio" aria-checked={on} onClick={() => update({ surface: s.id })}
                      className="flex flex-col items-center gap-1.5">
                <span className={`flex aspect-square w-full max-w-12 items-center justify-center rounded-2xl font-serif text-lg ${on ? 'ring-2 ring-[var(--r-accent)] ring-offset-2 ring-offset-[var(--r-card)]' : 'ring-1 ring-black/10'}`}
                      style={{ background: s.bg, color: s.fg }}>Aa</span>
                <span className={`text-[11px] ${on ? 'font-semibold' : 'text-[var(--r-ink3)]'}`}>{s.label}</span>
              </button>
            )
          })}
        </div>
      </Section>

      <Section title="Paper">
        <div role="radiogroup" aria-label="Paper texture" className="grid grid-cols-3 gap-2">
          {TEXTURES.map((t) => {
            const on = t.id === prefs.texture
            return (
              <button key={t.id} type="button" role="radio" aria-checked={on} onClick={() => update({ texture: t.id })}
                      className={`rounded-xl p-1.5 text-left transition-colors ${on ? 'bg-[var(--r-chip)] ring-2 ring-[var(--r-ink)]' : 'hover:bg-[var(--r-chip)]'}`}>
                <span className="bm-swatch block h-12 rounded-lg border border-black/5" data-texture={t.id} />
                <span className="block px-1 pt-1.5 text-xs font-semibold">{t.label}</span>
              </button>
            )
          })}
        </div>
        <label className={`flex items-center gap-3 ${prefs.texture === 'none' ? 'pointer-events-none opacity-40' : ''}`}>
          <span className="w-16 shrink-0 text-xs font-medium text-[var(--r-ink2)]">Strength</span>
          <input type="range" min="10" max="100" step="5" value={prefs.textureStrength} disabled={prefs.texture === 'none'}
                 onChange={(e) => update({ textureStrength: Number(e.target.value) })} className="flex-1" aria-label="Paper texture strength" />
        </label>
      </Section>

      <Section title="Layout">
        {isNarrow
          ? <p className="text-xs text-[var(--r-ink3)]">Phones show one page at a time; pinch to zoom into a page. Turn your phone or use a bigger screen for a two-page spread.</p>
          : (
            <>
              <Segmented label="Page layout" value={prefs.singlePage} onChange={(v) => update({ singlePage: v })}
                         items={[{ id: false, label: 'Two-page spread' }, { id: true, label: 'Single page' }]} />
              <Segmented label="Page size" value={prefs.zoomed} onChange={(v) => update({ zoomed: v })}
                         items={[{ id: false, label: 'Fit to window' }, { id: true, label: 'Enlarged' }]} />
            </>
          )}
      </Section>

      <Section title="Feel">
        <Toggle label="Page-turn sound" hint="A soft paper rustle on each turn" checked={prefs.sound} onToggle={() => update({ sound: !prefs.sound })} />
        <Toggle label="3D page curl" hint="Pages fold over like paper" checked={prefs.curl} onToggle={() => update({ curl: !prefs.curl })} />
      </Section>
    </ReaderPanel>
  )
}
