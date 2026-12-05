import api from "./api";

export const StaffDeleteAPI = {
  remove: (id: number) => api.delete(`/admin/management-staff/${id}`),
};
