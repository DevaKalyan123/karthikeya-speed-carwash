import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Camera, RefreshCw } from "lucide-react";
import { GalleryAPI, galleryImageUrl } from "../../services/galleryAPI";
import type { GalleryPhoto } from "../../services/galleryAPI";
import "./BeforeAfterGallery.css";

export default function BeforeAfterGallery() {
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [size, setSize] = useState(12);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let active = true;
    let controller: AbortController | null = null;
    setLoading(true);
    const load = async () => {
      if (controller) return;
      const current = new AbortController(); controller = current;
      try {
        const { data } = await GalleryAPI.getAll(page, current.signal);
        if (!active) return;
        const last = Math.max(1, Math.ceil(data.total / data.page_size));
        if (page > last) { setPage(last); return; }
        setPhotos(data.data); setTotal(data.total); setSize(data.page_size); setError(false);
      } catch { if (active && !current.signal.aborted) setError(true); }
      finally { if (controller === current) controller = null; if (active) setLoading(false); }
    };
    void load();
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void load(); }, 30000);
    const focus = () => { if (document.visibilityState === "visible") void load(); };
    window.addEventListener("focus", focus); document.addEventListener("visibilitychange", focus);
    return () => { active = false; controller?.abort(); window.clearInterval(timer); window.removeEventListener("focus", focus); document.removeEventListener("visibilitychange", focus); };
  }, [page, reload]);

  return <section id="before-after" className="ks-section ks-light ks-ba">
    <div className="ks-heading" data-reveal="zoom"><span>REAL RESULTS FROM OUR WORKSHOP</span><h2>BEFORE &amp; AFTER</h2><div className="ks-heading-line"/></div>
    <p className="ks-ba-intro" data-reveal>See the difference professional care makes. Explore our latest vehicle transformations.</p>
    {loading ? <div className="ks-ba-empty">Loading transformations…</div> : error ? <div className="ks-ba-empty"><Camera size={32}/><p>Photos are temporarily unavailable.</p><button className="ks-ba-control" onClick={() => setReload(v => v + 1)}><RefreshCw size={16}/> Try again</button></div> : photos.length === 0 ? <div className="ks-ba-empty"><Camera size={36}/><p>New before &amp; after photos will appear here soon.</p></div> : <><div className="ks-ba-grid">{photos.map(photo => <article key={photo.id} className="ks-ba-card" data-reveal="zoom"><div className="ks-ba-pair">{(["before", "after"] as const).map(side => <figure key={side}><img src={galleryImageUrl(photo.id, side)} alt={`${photo.title} — ${side} service`} loading="lazy"/><figcaption className={`ks-ba-${side}`}>{side.toUpperCase()}</figcaption></figure>)}</div><div className="ks-ba-caption"><h3>{photo.title}</h3>{photo.description && <p>{photo.description}</p>}</div></article>)}</div>{total > size && <div className="ks-ba-pagination"><button className="ks-ba-control" disabled={page <= 1} onClick={() => setPage(p => p - 1)}><ArrowLeft size={17}/> Previous</button><span>{page} / {Math.max(1, Math.ceil(total / size))}</span><button className="ks-ba-control" disabled={page * size >= total} onClick={() => setPage(p => p + 1)}>Next <ArrowRight size={17}/></button></div>}</>}
  </section>;
}
