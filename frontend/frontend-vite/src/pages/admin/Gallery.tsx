import { useEffect, useState, useRef } from "react";
import type { FormEvent } from "react";
import { Camera, UploadCloud, Trash2, RefreshCw, ImagePlus, Eye, ChevronLeft, ChevronRight, Sparkles, ShieldCheck, CheckCircle2, ArrowUpRight, CalendarDays } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import axios from "axios";
import { GalleryAPI, galleryImageUrl } from "../../services/galleryAPI";
import type { GalleryPhoto } from "../../services/galleryAPI";

import "./Gallery.css";

const MAX_SIZE = 5 * 1024 * 1024;
const errorMessage = (error: unknown, fallback: string) => axios.isAxiosError(error) ? error.response?.data?.message || fallback : fallback;

function PhotoInput({ label, file, onChange, disabled }: { label: string; file: File | null; onChange: (file: File | null) => void; disabled: boolean }) {
  const [preview, setPreview] = useState("");
  useEffect(() => {
    if (!file) { setPreview(""); return; }
    const url = URL.createObjectURL(file); setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return <label className={`kg-upload ${label === "Before" ? "kg-before" : "kg-after"} ${file ? "kg-ready" : ""}`}><div className="kg-upload-label"><ImagePlus size={18} />{label} Photo {file && <CheckCircle2 size={18} className="ml-auto"/>}</div>{preview ? <img src={preview} alt={`${label} preview`} className="kg-preview"/> : <div className="kg-drop"><span className="kg-cloud"><UploadCloud size={30}/></span><strong>Upload {label} Photo</strong><span className="text-sm">Click to choose an image</span></div>}<input type="file" accept="image/jpeg,image/png,image/webp" required disabled={disabled} className="kg-file" onChange={e => { const next = e.target.files?.[0] || null; if (next && (next.size > MAX_SIZE || (next.type && !["image/jpeg", "image/png", "image/webp"].includes(next.type)))) { toast.error("Choose JPG, PNG or WebP up to 5 MB"); e.target.value = ""; onChange(null); return; } onChange(next); }}/></label>;
}

export default function Gallery() {
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [size, setSize] = useState(12);
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [before, setBefore] = useState<File | null>(null);
  const [after, setAfter] = useState<File | null>(null);
  const [permission, setPermission] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<number | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setLoading(true); setLoadError(false);
    GalleryAPI.getAll(page, controller.signal).then(({ data }) => {
      if (!active) return;
      const last = Math.max(1, Math.ceil(data.total / data.page_size));
      if (page > last) { setPage(last); return; }
      setPhotos(data.data); setTotal(data.total); setSize(data.page_size);
    }).catch(() => { if (active) setLoadError(true); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [page, reload]);

  const publish = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    if (!title.trim() || !before || !after || !permission) { toast.error("Enter title, both photos and publication permission"); return; }
    const form = new FormData();
    form.append("title", title.trim()); form.append("description", description.trim());
    form.append("before_image", before); form.append("after_image", after); form.append("permission_confirmed", "true");
    setSaving(true);
    try {
      const { data } = await GalleryAPI.create(form);
      toast.success(data.message || "Photos published");
      formRef.current?.reset(); setTitle(""); setDescription(""); setBefore(null); setAfter(null); setPermission(false); setPage(1); setReload(v => v + 1);
    } catch (error) { toast.error(errorMessage(error, "Unable to publish photos")); }
    finally { setSaving(false); }
  };
  const remove = async (photo: GalleryPhoto) => {
    if (deleting !== null || !window.confirm(`Remove '${photo.title}' and both photos from the public website?`)) return;
    setDeleting(photo.id);
    try { const { data } = await GalleryAPI.remove(photo.id); setPhotos(prev => prev.filter(item => item.id !== photo.id)); toast.success(data.message); setReload(v => v + 1); }
    catch (error) { toast.error(errorMessage(error, "Unable to remove photos")); }
    finally { setDeleting(null); }
  };

  return <div className="kg-gallery space-y-6">
    <header className="kg-hero"><div className="kg-hero-copy"><div className="kg-kicker"><Sparkles size={17}/> WEBSITE CONTENT</div><h1 className="kg-title">Before &amp; After Gallery</h1><p className="text-sky-100 mt-2">Publish real vehicle transformations on the public website.</p><Link to="/#before-after" target="_blank" rel="noopener noreferrer" className="kg-website"><Eye size={18}/> View Website <ArrowUpRight size={17}/></Link></div><div className="kg-hero-icon" aria-hidden="true"><Camera size={76}/></div></header>
    <form ref={formRef} onSubmit={publish} className="kg-panel space-y-5"><div className="kg-section-head"><span className="kg-icon"><ImagePlus size={25}/></span><div><h2>Add Transformation</h2><p>Upload a matching before and after photo.</p></div><span className="kg-counter ml-auto">{Number(!!before) + Number(!!after)} / 2 photos</span></div><div><label htmlFor="gallery-title" className="field-label">Title</label><input id="gallery-title" className="form-input" value={title} maxLength={100} onChange={e => setTitle(e.target.value)} required disabled={saving} placeholder="E.g. Ceramic coating – SUV"/></div><div><label htmlFor="gallery-description" className="field-label">Description (Optional)</label><textarea id="gallery-description" className="form-input" rows={2} maxLength={300} value={description} onChange={e => setDescription(e.target.value)} disabled={saving} placeholder="Describe the work performed"/></div><div className="grid md:grid-cols-2 gap-4"><PhotoInput label="Before" file={before} onChange={setBefore} disabled={saving}/><PhotoInput label="After" file={after} onChange={setAfter} disabled={saving}/></div><p className="text-xs text-slate-500">JPG, PNG or WebP. Maximum 5 MB each. Photos are compressed and metadata removed automatically.</p><label className="kg-permission"><input type="checkbox" className="accent-sky-600 mt-1" checked={permission} disabled={saving} onChange={e => setPermission(e.target.checked)} required/><ShieldCheck size={21} className="shrink-0 text-sky-700"/><span>I have permission to publish these photos. No customer personal details, faces or visible registration plates without appropriate permission.</span></label><button className="kg-publish" disabled={saving || !before || !after || !permission || !title.trim()} type="submit"><UploadCloud size={18} className={saving ? "kg-spin" : ""}/>{saving ? "Publishing…" : "Publish to Website"}</button></form>
    <div className="kg-section-head flex-wrap"><span className="kg-icon"><Camera size={24}/></span><div className="grow"><h2 className="text-xl font-bold">Published Transformations</h2><p className="text-slate-500 text-sm mt-1">{total} photo pairs · visible publicly</p></div><button type="button" className="secondary-btn flex items-center gap-2" disabled={loading} onClick={() => setReload(v => v + 1)}><RefreshCw size={18} className={loading ? "kg-spin" : ""}/> Refresh</button></div>
    {loading ? <p className="card text-slate-500">Loading gallery…</p> : loadError ? <p className="card text-red-700">Unable to load gallery. Please refresh.</p> : !photos.length ? <div className="kg-panel kg-empty text-center py-10 text-slate-500"><Camera className="mx-auto text-sky-600 mb-3" size={36}/>No photos published yet.</div> : <div className="grid lg:grid-cols-2 gap-5">{photos.map(photo => <article key={photo.id} className="kg-panel kg-published space-y-3"><div className="grid grid-cols-2 gap-2">{(["before", "after"] as const).map(side => <div key={side} className="relative rounded-xl overflow-hidden bg-slate-100"><img src={galleryImageUrl(photo.id, side)} loading="lazy" alt={`${photo.title} ${side}`} className="w-full aspect-[4/3] object-contain"/><span className={`absolute top-2 left-2 rounded-lg px-2 py-1 text-white text-xs font-bold ${side === "before" ? "bg-orange-700" : "bg-emerald-700"}`}>{side.toUpperCase()}</span></div>)}</div><h3 className="font-bold break-words">{photo.title}</h3>{photo.description && <p className="text-slate-600 text-sm break-words">{photo.description}</p>}<div className="flex items-center flex-wrap justify-between gap-2"><small className="text-slate-500 flex items-center gap-2"><CalendarDays size={15}/>{new Date(photo.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</small><button type="button" className="inline-flex items-center gap-2 border border-red-200 text-red-700 rounded-xl px-3 py-2 font-semibold text-sm hover:bg-red-50 disabled:opacity-50" disabled={deleting !== null} onClick={() => remove(photo)}><Trash2 size={16}/>{deleting === photo.id ? "Removing…" : "Delete Pair"}</button></div></article>)}</div>}
    {!loading && !loadError && total > size && <div className="flex items-center justify-center gap-4"><button className="secondary-btn flex items-center gap-1" disabled={page <= 1} onClick={() => setPage(p => p - 1)}><ChevronLeft size={18}/> Previous</button><span>Page {page} of {Math.ceil(total / size)}</span><button className="secondary-btn flex items-center gap-1" disabled={page * size >= total} onClick={() => setPage(p => p + 1)}>Next <ChevronRight size={18}/></button></div>}
  </div>;
}
