import api from "./api";

export const AdminRequestListAPI = {
  getAll: () => api.get("/admin/requests", { params: { request_list: "1" } }),
  remove: (id: number) => api.delete(`/admin/requests/${id}`),
};
