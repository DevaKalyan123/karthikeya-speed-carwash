import api from "./api";

export interface GalleryPhoto {
  id: number;
  title: string;
  description: string | null;
  created_at: string;
}

export interface GalleryPage {
  success: boolean;
  data: GalleryPhoto[];
  total: number;
  page: number;
  page_size: number;
}

export const galleryImageUrl = (id: number, side: "before" | "after") => {
  const base = (api.defaults.baseURL || "/api").replace(/\/+$/, "");
  return `${base}/gallery/${id}/${side}`;
};

export const GalleryAPI = {
  getAll: (page = 1, signal?: AbortSignal) => api.get<GalleryPage>("/gallery/", { params: { page }, signal }),
  create: (data: FormData) => api.post("/gallery/", data),
  remove: (id: number) => api.delete(`/gallery/${id}`),
};
