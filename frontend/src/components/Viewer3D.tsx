import * as $3Dmol from '3dmol';
import { useEffect, useRef, useState } from 'react';

const STYLES = {
  'Boules et bâtonnets': { stick: { radius: 0.12 }, sphere: { scale: 0.25 } },
  'Bâtonnets': { stick: { radius: 0.18 } },
  'Compact (sphères)': { sphere: {} },
};
type StyleName = keyof typeof STYLES;

export default function Viewer3D({ molblock }: { molblock: string }) {
  const host = useRef<HTMLDivElement>(null);
  const viewer = useRef<ReturnType<typeof $3Dmol.createViewer> | null>(null);
  const [style, setStyle] = useState<StyleName>('Boules et bâtonnets');
  const [hydrogens, setHydrogens] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const element = host.current!;
    try {
      viewer.current = $3Dmol.createViewer(element, { backgroundColor: 'white' });
      viewer.current.addModel(molblock, 'sdf', { keepH: true });
      viewer.current.zoomTo();
    } catch {
      setFailed(true);
      return;
    }
    const observer = new ResizeObserver(() => viewer.current?.resize());
    observer.observe(element);
    return () => {
      observer.disconnect();
      viewer.current = null;
      element.replaceChildren();
    };
  }, [molblock]);

  useEffect(() => {
    const v = viewer.current;
    if (!v) return;
    v.setStyle({}, STYLES[style]);
    if (!hydrogens) v.setStyle({ elem: 'H' }, {});
    v.render();
  }, [style, hydrogens, molblock]);

  if (failed) return <p className="text-sm text-red-700">L'affichage 3D nécessite WebGL, indisponible dans ce navigateur.</p>;

  return (
    <div>
      <div className="no-print mb-3 flex flex-wrap items-center gap-4 text-sm">
        <select aria-label="Style 3D" className="field !w-auto" value={style} onChange={(e) => setStyle(e.target.value as StyleName)}>
          {Object.keys(STYLES).map((name) => <option key={name}>{name}</option>)}
        </select>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={hydrogens} onChange={(e) => setHydrogens(e.target.checked)} /> Afficher les hydrogènes
        </label>
        <button type="button" className="btn-secondary" onClick={() => { viewer.current?.zoomTo(); viewer.current?.render(); }}>Recentrer la vue</button>
      </div>
      <div ref={host} className="relative h-96 w-full overflow-hidden rounded-lg border border-slate-200" />
    </div>
  );
}
